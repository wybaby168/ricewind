# V11 facial geometry refinement

This folder records a real geometry edit of the existing Meshy head. `before/` and `after/` use the same orthographic camera, Blender Cycles CPU lighting, exposure, and 48 samples. The clay views disable all textures and normal maps. They are source-mesh inspections, **not browser screenshots**. The source head in these images still contains its original painted eye regions; the playable game removes those regions and inserts the separate eye assemblies in its facial-rig step.

## Adopted edit

1. Weld geometric position groups while retaining every original UV split, texture coordinate, and index-buffer winding.
2. Apply locally weighted, nonshrinking surface fairing to the cheeks, nasal-wing surroundings, perioral skin and anterior chin. Smooth support masks preserve broader skull volume and a continuous neck transition.
3. Replace the old broad rectangular exclusions with narrow anatomical constraints around the measured eye apertures and lip seam. Actual source aperture boundary vertices remain fixed.
4. Soften the generated mouth-corner pits and lower-lip skin bulges using a conservative secondary fairing pass, without rescaling the entire head or moving the neck attachment.
5. Reconstruct smooth normals on welded position groups. In the small mouth-corner patches, use area-weighted geometric normals with a continuous 3–9 mm canonical falloff. This stops microscopic cap faces from disproportionately changing a vertex normal and producing isolated white highlights.
6. Transfer the same deformation field to the lower LOD, preserving all shared geometric positions.

The local moving-least-squares and unfolding experiments were not adopted. They were removed from the final preparation script. The geometry remains the existing triangular game mesh, with 31,568 high-LOD and 15,784 low-LOD triangles. No higher triangle count is presented as a quality claim.

## Reproduce

```sh
python scripts/prepare-v11-head.py
```

This writes the geometry stage of `src/assets/hinako-head-v11.glb`, the high-only inspection GLB and `refinement.json`. The root integration's material baking step must run afterward to restore the final production PBR maps; the preparation script intentionally begins from the exact V10 geometric source.

```sh
python scripts/audit-v11-head-geometry.py
```

The audit reads the final asset without modifying it, including after PBR baking. It compares both LODs to V10 for original UV and index order, finite unit normals, exact protected neck coordinates, exact UV-split positions, absence of newly reversed nondegenerate triangles, and unchanged original base-colour image bytes.

```sh
blender -b -t 6 --python scripts/review-v11-sculpt.py -- \
  --asset validation-v11/sculpt/high-inspection.glb \
  --out validation-v11/sculpt/after \
  --views front threequarter side --modes clay material --samples 48 --size 640
```

## Evidence and interpretation

- `refinement.json` records the frozen geometry stage before the root material bake. Its asset hash is expected to differ from the final asset after additional PBR maps are embedded.
- `geometry-invariants.json` records the latest read-only audit of the actual production asset and its current hash.
- `before/` and `after/` expose the nose, cheeks, lip corners and chin as geometry under matching illumination. The game-material portraits in the overall V11 review additionally show the assembled independent eyes, oral parts and hair.
- Both LODs preserve 2,109 protected neck vertices exactly. UV-split position error is zero in the audit. Original UVs and base-colour image bytes are unchanged.

These checks establish specific structural and visual improvements. They do not certify artist-authored quad retopology, every possible animated self-intersection, or an AAA production art quality designation.
