# V5 character and world checks

The runnable checks use the actual packaged `src/assets/hinako-game.glb`, its
Meshy animations, and production source files. All paths below are relative to
the repository root. JSON reports include input hashes so later changes can be
distinguished from the tested asset.

## Reproduce the checks

```sh
node tests/check-appearance.mjs
python tests/verify-repaired-rig.py
node tests/check-hand-rig.mjs
node tests/world-integration.mjs
```

The Node character runtime uses Three from this repository and `@napi-rs/canvas`
from `CODEX_PRIMARY_RUNTIME_NODE_MODULES`. Python checks require NumPy. These
checks do not use a WebGL renderer. Browser controls, GPU shader compilation,
lighting, visual occlusion and performance need the separate browser/render
review; passing these JSON reports does not prove those visual properties.

`world-integration.mjs` evaluates the real world, physics, and gameplay modules
and runs `main.js`'s `syncAvatar` function verbatim. It loads the existing field
textures and the repaired character. The checks cover moving-bike dismount
rejection, braking and dismount, parked bike transforms and crank/wheel phases,
walking, the actual house doorway and entry step, tea/radio interactions,
nonduplicate memories, save/restore, house exit and remount. Its fixtures place
the walker near the house and individual objects; they do not assert an
uninterrupted navigable route from spawn across the entire map. Door collision,
entrance traversal, exit traversal and mounting use the production controller.
Head positions are checked against actual head-weighted, skinned vertices in
ride, walk, indoor and remounted poses.

## Rig repair reproduction

The original Meshy rig had duplicate leg chains, unanimated leg influences,
cross-side shin influences, a missing named right ankle, and foot weights
extending into the upper body. `tests/repair-rig.py` repairs this inspected asset
without editing its vertex positions, normals or UVs:

```sh
python tests/repair-rig.py INPUT.glb LEG_FIXED.glb --report leg-repair.json
python tests/repair-hand-rig.py LEG_FIXED.glb HANDS_FIXED.glb --report hand-repair.json
```

Run these commands separately for the supplied rig, walking, running and idle
files before the existing asset-packaging step. The files are explicit command
arguments because the source Meshy exports are not duplicated into the website.
The repair is specific to this inspected character, not a general auto-rigger.

The right hand originally had eight joints covering two incorrectly positioned
finger chains. The hand repair retains the actual right wrist, mirrors the
intact left five-finger bind frames, adds twelve missing joints, and transfers
weights only within the right hand. It keeps geometry, UVs, normals, materials,
the arm root and all weights outside that hand unchanged. The corrected result
has 75 joints. The corresponding right finger animation channels are converted
into the new bind frames. The original source files are retained.

`check-hand-rig.mjs` independently loads the output through GLTFLoader, verifies
all five four-joint chains, exercises walk/run/idle animation and CPU skinning,
and bends the right index to confirm a local skin response. It does not certify
the final bicycle grip pose; that belongs to the actual contact and posed-mesh
review.

## Appearance preservation

`check-appearance.mjs` applies the production appearance module to actual model
geometry under a scaled and rotated parent. It checks that only the
bounded nasal region changes, the maximum canonical displacement stays below
3 mm, eye regions have zero tone blending, and UVs, triangle indices and skin
attributes stay unchanged. It also checks finite unit normals, shader injection
and idempotence. The 4K original eye/hair detail remains the base map, with the
generated tone texture blended only over the supported cheek/lip region.

For a reproducible CPU portrait with the equivalent material:

```sh
blender -b --python tests/render-appearance.py
```

This reads the packaged textures directly, uses the same nose deformation and
face mask, and writes `appearance-render.png` and `appearance-render.json` here.
The Blender render is an equivalent material review, not a WebGL screenshot.

## Historical source evidence

`source-audits/` retains the earlier original Meshy topology, material, UV,
retexture, bone and independent leg-repair reports. Those files describe the
source and intermediate assets at the hashes recorded in them. The top-level
reports describe the current packaged output. The original geometry hash
manifest lets the final rig verifier prove that position/normal/UV/index arrays
still match the supplied Meshy geometry without storing another large GLB.
