"""Compare the two baked facial LODs in their canonical rest frames.

From the repository root run
blender -b --factory-startup --python-exit-code 1 -P tests/verify-v18-normals.py

The script also runs with ordinary Python and NumPy. For Blender arguments,
add -- followed by --base PATH --candidate PATH --out PATH as needed.
"""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import struct
import sys

import numpy as np


def read_head(file):
    blob = file.read_bytes()
    magic, version, size, length, kind = struct.unpack_from('<4s4I', blob)
    if (magic, version, size, kind) != (b'glTF', 2, len(blob), 0x4e4f534a):
        raise ValueError(f'Expected a binary glTF 2.0 file at {file}')
    doc = json.loads(blob[20:20+length])
    if blob[24+length:28+length] != b'BIN\0':
        raise ValueError(f'Embedded BIN chunk missing from {file}')

    def read(index):
        a = doc['accessors'][index]
        view = doc['bufferViews'][a['bufferView']]
        dtype = np.dtype({5126:'<f4', 5125:'<u4', 5123:'<u2', 5121:'u1'}[a['componentType']])
        dims = {'VEC2':2, 'VEC3':3, 'SCALAR':1}[a['type']]
        if 'sparse' in a or view.get('buffer', 0) != 0:
            raise ValueError('This test requires dense embedded mesh data')
        offset = 28 + length + view.get('byteOffset', 0) + a.get('byteOffset', 0)
        stride = view.get('byteStride', dims*dtype.itemsize)
        return np.ndarray((a['count'], dims), dtype=dtype, buffer=blob,
                          offset=offset, strides=(stride, dtype.itemsize))

    levels = {}
    for node in doc['nodes']:
        lod = node.get('extras', {}).get('hinakoSourceLOD')
        if lod not in ('high', 'low'):
            continue
        mesh = doc['meshes'][node['mesh']]
        prim, = mesh['primitives']
        attrs = prim['attributes']
        if prim.get('mode', 4) != 4 or lod in levels:
            raise ValueError(f'Expected one triangle mesh per LOD in {file}')
        levels[lod] = dict(p=read(attrs['POSITION']).astype(float),
                           n=read(attrs['NORMAL']).astype(float),
                           uv=read(attrs['TEXCOORD_0']),
                           t=read(prim['indices']).reshape(-1, 3).astype(int))
    if set(levels) != {'high', 'low'}:
        raise ValueError(f'Missing high or low LOD in {file}')
    return sha256(blob).hexdigest(), doc['scenes'][0]['extras']['hinakoFit'], levels


def dot(a, b):
    return np.einsum('...i,...i->...', a, b)


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1.e-18)


def triangle_normals(p, t):
    a, b, c = p[t].transpose(1, 0, 2)
    return np.cross(b-a, c-a)


def reference_frame(p, t):
    # Weld only EXACT copies at UV splits. The two sides of a mouth or
    # lid can be arbitrarily close, so distance-based welding is unsafe.
    q, first, back = np.unique(p, axis=0, return_index=True, return_inverse=True)
    back = back.ravel()
    triangles = back[t]
    raw = triangle_normals(q, triangles)
    face = unit(raw)
    area = np.linalg.norm(raw, axis=1) * .5
    ref = np.zeros_like(q)
    for i in range(3):
        j, k, l = triangles[:, [i, (i+1)%3, (i+2)%3]].T
        alpha = np.arctan2(2*area, dot(q[k]-q[j], q[l]-q[j]))
        np.add.at(ref, j, face*alpha[:, None])
    # Each triangle distributes one third of its area to each corner.
    mass = np.bincount(triangles.ravel(), weights=np.repeat(area/3, 3), minlength=len(q))
    return q, first, back, unit(ref), mass


def measure(mesh):
    q, first, back, ref, mass = reference_frame(mesh['p'], mesh['t'])
    n = mesh['n']
    if not np.isfinite(n).all():
        raise ValueError('Non-finite vertex normals')
    cosine = np.clip(dot(unit(n[first]), ref), -1, 1)
    angle = np.rad2deg(np.arccos(cosine))
    x, y, z = q.T * 1000
    u = np.abs(x)
    full = (u < 68) & (z > 45) & (y > 690) & (y < 830)
    regions = {
        'face':full,
        'lids':full & (y > 795) & (y < 812) & (u > 12) & (u < 55),
        'underEyes':full & (y > 783) & (y < 795) & (u > 14) & (u < 55),
        'cheeks':full & (y > 735) & (y < 783) & (u > 34) & (u < 60),
        'chin':(y > 690) & (y < 724) & (u < 61) & (z > 50),
        'nose':full & (y > 751) & (y < 778) & (u < 21),
        'lips':full & (y > 726) & (y < 750) & (u < 31),
    }
    metrics = {}
    for name, mask in regions.items():
        if not mask.any() or not np.all(np.linalg.norm(ref[mask], axis=1) > .9999):
            raise ValueError(f'Undefined geometric reference in {name}')
        values = angle[mask]
        index = np.argsort(values, kind='stable')
        weights = mass[mask][index]
        p50, p95, p99 = np.interp([.5, .95, .99], weights.cumsum()/weights.sum(), values[index])
        reversed_mask = mask & (cosine < 0)
        metrics[name] = dict(vertices=int(mask.sum()), areaMM2=float(weights.sum()*1.e6),
                             p50Deg=float(p50), p95Deg=float(p95), p99Deg=float(p99),
                             maxDeg=float(values.max()), unweightedP95Deg=float(np.percentile(values, 95)),
                             reversedVertices=int(reversed_mask.sum()),
                             reversedAreaFraction=float(mass[reversed_mask].sum()/weights.sum()))
    return dict(vertices=len(n), weldedVertices=len(q), triangles=len(mesh['t']),
                maxUnitLengthError=float(np.max(abs(np.linalg.norm(n, axis=1)-1))),
                maxUVSplitDelta=float(np.max(abs(n-n[first][back]))), regions=metrics)


def neck_mask(p, t, fit):
    # Recover the true cut segments instead of using only height, which
    # would incorrectly classify the protruding chin as part of the neck.
    cut = fit['cutY']
    radius = max(fit['blendHeight'], fit['skinHeight'])
    near = np.flatnonzero(abs(p[:, 1]-cut) <= radius)
    distance2 = np.full(len(near), np.inf)
    triangles = p[t]
    count = 0
    for face in triangles[(triangles[:,:,1].min(1)<cut) & (triangles[:,:,1].max(1)>=cut)]:
        points = []
        for a, b in zip(face, face[[1,2,0]]):
            if (a[1] < cut) != (b[1] < cut):
                points.append(a + (b-a)*((cut-a[1])/(b[1]-a[1])))
        if len(points) != 2:
            continue
        direction = points[1] - points[0]
        if direction @ direction < 1.e-20:
            continue
        count += 1
        relative = p[near] - points[0]
        alpha = np.clip(np.einsum('ij,j->i', relative, direction) / (direction @ direction), 0, 1)
        delta = relative - alpha[:, None]*direction
        distance2 = np.minimum(distance2, dot(delta, delta))
    if not count:
        raise ValueError('No neck cut on source mesh')
    return near[distance2 <= radius**2]


def compare(a, b, fit):
    before, after = measure(a), measure(b)
    if a['p'].shape != b['p'].shape or not np.array_equal(a['t'], b['t']):
        raise ValueError('Vertex layout or triangle indices changed')
    old_tri = triangle_normals(a['p'], a['t'])
    new_tri = triangle_normals(b['p'], b['t'])
    inverted = int((dot(old_tri, new_tri) < 0).sum())
    neck = neck_mask(a['p'], a['t'], fit)
    motion = np.linalg.norm(b['p']-a['p'], axis=1)*1000
    previous, current = before['regions']['face'], after['regions']['face']
    checks = {
        'unchangedUVs':np.array_equal(a['uv'], b['uv']),
        'noFlippedTriangles':inverted == 0,
        'neckBlendPositionsUnchanged':np.array_equal(a['p'][neck], b['p'][neck]),
        'neckBlendNormalsUnchanged':np.array_equal(a['n'][neck], b['n'][neck]),
        'unitNormals':after['maxUnitLengthError'] < 1.e-6,
        'weldedNormalContinuity':after['maxUVSplitDelta'] == 0,
        'noReversedFaceNormals':current['reversedVertices'] == 0,
        'faceP95Improves':current['p95Deg'] < previous['p95Deg'],
    }
    return dict(passed=all(checks.values()), checks=checks, invertedTriangles=inverted,
                protectedNeckVertices=len(neck), maxDisplacementMM=float(motion.max()),
                before=before, after=after)


def main(args):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--base', type=Path, default=Path('src/assets/hinako-head-v17.glb'))
    parser.add_argument('--candidate', type=Path, default=Path('src/assets/hinako-head-v18.glb'))
    parser.add_argument('--out', type=Path, default=Path('validation-v18/normals.json'))
    options = parser.parse_args(args)
    old_sha, old_fit, base = read_head(options.base)
    new_sha, new_fit, candidate = read_head(options.candidate)
    if old_fit != new_fit:
        raise ValueError('Registration of the head changed')
    levels = {lod:compare(base[lod], candidate[lod], old_fit) for lod in ('high', 'low')}
    report = dict(passed=all(v['passed'] for v in levels.values()),
                  inputs=dict(base=options.base.name, baseSHA256=old_sha,
                              candidate=options.candidate.name, candidateSHA256=new_sha),
                  method='Canonical rest meshes with coincident UV vertices welded. Reference directions are corner-angle-weighted unit triangle normals. Percentiles use a linear interpolation over cumulative incident area. Reversed vertices have a negative dot product with the geometric reference.',
                  scope='Baked vertex normals only. Does not evaluate animated eyelids, tangent-space maps, lighting, perceived likeness or frame rate.',
                  levels=levels)
    options.out.parent.mkdir(parents=True, exist_ok=True)
    options.out.write_text(json.dumps(report, indent=2, allow_nan=False)+'\n')
    for name, level in levels.items():
        prev, next_ = (level[k]['regions']['face'] for k in ('before', 'after'))
        print(f"{name}  P95 {prev['p95Deg']:.2f} -> {next_['p95Deg']:.2f} degrees"
              f"  reversed {prev['reversedVertices']} -> {next_['reversedVertices']}"
              f"  neck {level['protectedNeckVertices']} vertices  passed {level['passed']}")
    if not report['passed']:
        raise AssertionError({k:[n for n, passed in v['checks'].items() if not passed] for k,v in levels.items()})


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ([] if 'bpy' in sys.modules else sys.argv[1:])
    main(args)
