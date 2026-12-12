# Hinako V7 head component and neck graft

## Asset decision

The new T2.5/N1 candidate (`01a263c1-f2ef-727c-9ecb-208d87164ffa`) was inspected as its actual GLB in Blender Cycles, both with its material and with all textures disabled. The nostril folds and irregular mouth corners remain in clay. It has no normal texture, so those defects are in the geometry. That candidate was not accepted for the game.

The preferred component is extracted from the user's existing high-detail Meshy 7.1 source (`8e85b4c1-b43b-4e0d-aa0a-5bbaa101e0b7`). `scripts/extract-meshy-head.py` keeps the original positions, normals, UVs and material images. A provisional canonical cut at 0.660 retains crossing triangles so the runtime can make an exact neck cut later. No geometry was decimated or smoothed during extraction.

- Source body: 1,562,842 triangles, 866,018 vertices.
- Extracted head/neck: 246,300 triangles, 137,976 vertices.
- Production component: `src/assets/hinako-head.glb`, prepared by the parent task's `scripts/prepare-hinako-head.py` with unchanged geometry and original 4K colour re-encoded for delivery.
- The original high-detail forehead has no open boundary. After spatial welding at 1e-6 source units, the extracted component has no non-manifold edges; its only boundary loops are at the provisional lower cut. The dark fringe recess must not be treated as a hole and filled with a second scalp.

The high-detail component has a more coherent nose, lip and cheek surface than the new candidate. This is a relative visual finding, not blanket acceptance of every facial expression or lighting condition.

## Coordinate fit

The original rigged body is ground-normalized in source metres. The high-detail source is centered. Both become the same canonical frame with Y up and +Z forward:

```js
const fit = {
  scale: 1.000087857246399,
  position: [
    -0.00008451190946168197,
    -0.00025849825101786905,
    -0.0026907378911511515
  ]
};
```

The game normalizes the full character to 1.585 m. The graft cuts at canonical Y=0.680, corresponding to about 1.35936 m in the standing actor frame. This is the narrow neck, above the sailor collar and below the chin.

## Graft behaviour

`window.graftHinakoMeshyHead(THREE, options)` removes the old head triangles, retains unused source vertices for stable historical bounds, clips the new component at the same cut and creates a `SkinnedMesh` sharing the original body's skeleton and bind matrices.

The old neck was not rigidly weighted to the Head joint: around the cut it had approximately 62% Head and 28% Neck influence, plus residual shoulder influence. A separate head parented only to Head would therefore detach under rotation. The graft copies original boundary weights and interpolates toward Head=1 above the neck.

Both boundaries are subdivided to the same 379 spatial samples. Matching only a subset of points would leave T-junctions and different interpolated skinning. Boundary normals follow the body, and the new neck shape relaxes to the unmodified source head over 0.035 canonical units. Skin weights relax to Head over 0.040 units, keeping the upper chin, lips, nose and eyes rigidly attached to the same head joint.

Only the narrow neck material transition blends colours sampled from the body's native colour map using UVs from the original body surface. Samples are decoded to linear RGB vertex colours before interpolation: interpolating UV coordinates between the two different atlases would cross unrelated UV islands and create black streaks. The complete face keeps its Meshy colour map and UVs. This addresses the otherwise visible horizontal colour cut. The production asset has no additional generated normal map; the CPU review renderer also supports fading a head normal map at the neck when inspecting raw sources.

The result exposes `headMeshes`, `canonicalToMesh`, `meshToCanonical`, a `hinakoCanonical` vertex attribute, `auditSeam()` and `dispose()`. These let the facial controller operate on the native head surface rather than adding detached skin rings.

## Verification and limits

`tests/v7-head-graft.mjs` loads the actual production body and head. Neutral, left/right look, downward look and a riding head/neck combination all give zero measured separation across 379 shared boundary samples in this environment. See `head-graft-seam.json`. Graft construction took about 3 seconds in Node on this host; this is a load-time observation, not a browser frame-rate claim.

The graft currently retains 237,555 head triangles after the final cut. Its correctness tests do not establish that a face looks natural. Expression quality, arm poses, secondary motion and game lighting remain separate visual checks performed on actual evaluated production geometry. `tests/export-v7-head.mjs` and `tests/render-v7-head-poses.py` export each material's real texture maps and support that inspection; they do not produce WebGL screenshots.

## Near and far detail

The graft also extracts the original low-detail head from the same body asset before cutting it. This far model keeps its original face surface, UVs and material, shares the body's skeleton, and receives the same fully subdivided neck boundary. It contains 5,167 triangles and 3,940 vertices. It does not contain the rejected V6 facial additions, and does not need another texture download or generation.

`setDetail(cameraDistance, quality)` returns `high` or `low`. Only one head is visible at a time. The default is high when no finite camera distance is supplied. The transition uses hysteresis:

| Quality | Switch into high below | Switch out of high above |
| --- | ---: | ---: |
| High | 3.8 m | 4.8 m |
| Medium | 3.0 m | 4.0 m |
| Low | 2.0 m | 2.8 m |

`headMeshes` remains the high-detail mesh list for facial preparation. `lowRoot` and `lowMeshes` expose the far representation; `meshes` contains both. The facial controller must follow the high head's visibility for its separate internal parts. `metrics.activeLod`, `visibleTriangles`, `allocatedTriangles`, `lowHeadTriangles` and `lodSwitches` expose the current state.

Secondary motion skips all hidden records, including geometry writes and normal reconstruction. A head that becomes visible is refreshed using the current wind phase even when the update has zero elapsed time. A visible head without a skirt also avoids redundant position-buffer uploads on frames where wind is not due.

`tests/v7-head-lod.mjs` checks the actual assets. All 25 checks passed: hysteresis, one visible head, near detail on low quality, identical posed neck boundaries in both representations, zero hidden-high position/normal writes, current-phase reactivation, neck continuity under wind, and cleanup. The measured wind vertex sets are 66,288 for high and 1,638 for low. These are workload counts, not a browser FPS claim. See `head-lod.json`.

## Production face integration and UV correction

`tests/v7-face-lod.mjs` loads the current production facial controller and oral asset through the real character factory. Its 15 checks passed, including high-to-low-to-high eye/oral visibility, automatic finite geometry and matrices, immediate reactivation, and closed-neutral neck continuity. The returned `visibleTriangles` reads the current facially prepared geometry, so it correctly includes the altered eye/lip boundary topology.

A thin vertical line on the viewer's right neck was traced to four body boundary triangles using a vertex from the wrong original UV island. The line remained when normal maps were disabled, disappeared in a clay render, and the affected triangle's U coordinates jumped from approximately 0.953 to 0.021. This was a UV-index reuse bug in boundary refinement, not a gap or a source-head deformation. The cache now keys vertices by position **and native UV**, while a separate spatial map maintains exact shared-skeleton seam correspondence. No source texture, position, normal or skin weight was changed. The UV regression check finds zero such neck triangles; actual front and three-quarter evaluated renders in `meshy-v7/neck-uv-fixed/` show the line removed.

CPU timing in these reports is diagnostic and host-dependent. One initial integration run measured 5.12 seconds for construction and 20.88/3.83 ms for high/low complete actor updates. A later correction run overlapped a Blender render and is deliberately not used as a performance comparison. `wind-profile-before.json` separates the actor update stages to identify a concrete optimization target rather than extrapolating these measurements to browser FPS.

## Bounded strand-update optimization

Profiling isolated secondary motion as the dominant CPU stage. Separate head records contain only hair motion; their per-vertex spatial sine/cosine phases and normalized radial directions are therefore cached at construction. The running frame evaluates six temporal trigonometric terms per visible head and uses angle addition inside the vertex loop. The generic cloth/collar path, motion frequency, normal reconstruction and hidden-record behavior remain unchanged. The two head caches total 4,347,264 bytes.

`tests/v7-wind-cache.mjs` compares this path against the captured previous module on the same actual character and shared skeleton, alternating the execution order and excluding 24 warm-up frames. Over 72 measured frames the secondary-update mean was 13.57 ms before and 10.66 ms after, a 21.5% reduction. These figures exclude main pose, face and rendering work. Across 1,436,697 checked vertex samples, including low-detail updates and immediate near reactivation, final Float32 positions and recalculated normals were identical in this run; both neck seams remained coincident. See `wind-cache.json`. This narrow improvement does not remove the remaining normal-reconstruction CPU cost and does not establish a browser frame rate.
