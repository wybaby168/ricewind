"""Bind the official CC0 MakeHuman eye data to original-index base vertices.

Reference preparation only; this does not modify production head/rider code.
The optional .npy array must contain all 19,158 base vertices in original order.
"""
from pathlib import Path
import argparse
import numpy as np


def bind_eyes(base, mhclo):
    scales = np.ones(3)
    refs, weights, offsets = [], [], []
    reading = False
    for line in mhclo.splitlines():
        fields = line.split()
        if not fields or line.startswith('#'):
            continue
        if fields[0] in ('x_scale', 'y_scale', 'z_scale'):
            axis = 'xyz'.index(fields[0][0])
            a, b = map(int, fields[1:3])
            scales[axis] = abs(base[a, axis] - base[b, axis]) / float(fields[3])
        if fields[0] == 'verts':
            reading = True
            continue
        if reading:
            if len(fields) != 9:
                break
            refs.append([int(s) for s in fields[:3]])
            weights.append([float(s) for s in fields[3:6]])
            offsets.append([float(s) for s in fields[6:]])
    refs = np.asarray(refs)
    weights = np.asarray(weights)
    offsets = np.asarray(offsets)
    return (base[refs] * weights[:, :, None]).sum(axis=1) + offsets * scales


def write_obj(path, original_lines, vertices):
    index = 0
    result = []
    for line in original_lines:
        if line.startswith('v '):
            p = vertices[index]
            result.append('v %.8f %.8f %.8f' % tuple(p))
            index += 1
        else:
            result.append(line)
    assert index == len(vertices)
    path.write_text('\n'.join(result) + '\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--npy', type=Path)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    root = Path(__file__).parent
    if args.npy:
        base = np.load(args.npy)
    else:
        base = np.asarray([
            [float(s) for s in line.split()[1:]]
            for line in (root / 'base.obj').read_text().splitlines()
            if line.startswith('v ')
        ])
    vertices = bind_eyes(base, (root / 'high-poly.mhclo').read_text())
    write_obj(args.output, (root / 'high-poly.obj').read_text().splitlines(), vertices)
    print(args.output, len(vertices), 'vertices', vertices.min(0), vertices.max(0))
