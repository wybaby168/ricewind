"""Measure a local Creator export in the same frame as the web head.
Requires the private HinakoCreator authoring workspace. Writes aggregate
measurements only. This is optional and never needed to build the game.
"""
import json
import sys
from pathlib import Path

import numpy as np

root = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(sys.argv[1]).resolve() / 'Tools'))
from portrait22 import W, corr, layers, load, mm

transform = np.array(json.loads((root / 'authoring/metahuman/head-space.json').read_text())).reshape(4, 4)
inverse = np.linalg.inv(transform[:3, :3])
origin = transform[3, :3] * 1000
base, _ = load('rigRead/0')
rest = np.loadtxt(W / 'studio20-rest.xyz')
m, n = base.mean(0), rest.mean(0)
u, d, vt = np.linalg.svd(mm((base - m).T, rest - n))
rotation = mm(u, vt)
assert np.linalg.det(rotation) > .999
similarity = rotation * d.sum() / np.sum((base - m)**2)
result = {
    'frame': 'Canonical game head mm. V22 MetaHuman alignment, including neutral corrections.',
    'method': 'Both sides pooled by absolute X. Z range of vertices within one model mm of each section. No source geometry.',
    'sections': {}
}
for part in [5, 7, 8]:
    points, _ = load('rigRead/' + str(part))
    raw = mm(points - m, similarity) + n
    body, eye = corr(raw, part)
    current = raw + body + eye
    upper, lower = layers(current, part)
    aligned = mm(current + upper + lower - origin, inverse)
    x, _, z = aligned.T
    x = abs(x)
    assert np.isfinite(aligned).all()
    samples = {}
    for station in [16,18,20,22,25,28,35,42,48,51]:
        band = z[abs(x - station) < 1.0]
        if len(band):
            samples[station] = [round(float(v), 3) for v in (band.min(), band.max())]
    result['sections'][part] = {
        'absX': [round(float(v), 3) for v in (x.min(), x.max())],
        'zAtAbsX': samples
    }
out = root / 'validation-v23/eyes/assembly-sections.json'
out.write_text(json.dumps(result, indent=2) + '\n')
print(result['sections'][7])
