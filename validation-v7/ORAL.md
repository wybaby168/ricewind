# Meshy oral anatomy integration

Source task: `01a263d1-4e7a-7043-b873-08ba0b7e9845`.

The prepared asset retains all 11,996 generated triangles and the original UV
layout. Its upper arch contains the original gingiva/palate and tooth surfaces.
Its lower arch contains the original lower gingiva, teeth and tongue; the tongue
is fused into that native soft-tissue component rather than independently rigged.
The 2K N1 colour texture is encoded as JPEG quality 94 with 4:4:4 sampling. Geometry
was neither decimated nor replaced by procedural teeth.

The source was an exploded anatomy display. Placement uses the actual central
incisor edges and sampled occlusal planes to correct the presentation pitches.
The resulting upper/lower widths are 62/59 mm in the canonical frame. The upper
incisal edge is at approximately Y=0.7315, with enamel no farther forward than
Z=0.094. The lower incisal edge is at approximately Y=0.731, with enamel no farther
forward than Z=0.0925. The complete transforms are in `oral-preparation.json`.

`window.createHinakoOralParts(THREE, {asset, parent})` attaches immutable shared
geometry to a canonical-frame head parent. `upper` is stationary. `lower` is a
group pivoted at `[0, 0.755, -0.025]`; `update(open)` sets its positive-X angle to
`0.065 * clamp(open, 0, 1)`. Normal small speech openings of 0.2–0.35 lower the
front dental point by approximately 1.5–2.7 mm. Native maps and geometry are shared;
the module owns only its pose groups and cloned materials.

## Checks completed

- `node tests/v7-oral.mjs`: 11,996 triangles retained; opening lowers/retracts the
  lower arch; exact reset; source vertex data unchanged; disposal preserves shared
  geometry. Ninety-six front-tooth samples viewed from front and +/-25 degrees
  are occluded by the unchanged high-detail Meshy head in closed pose. Minimum
  measured concealment is 6.62 mm. The oral group is not hidden to pass this check.
- `python3 tests/v7-oral-clearance.py`: at 36,286 overlapping X/Z samples, native
  upper/lower surfaces retain at least 0.587 mm vertical clearance with no sampled
  penetration. This includes all native soft tissue and teeth.
- Actual prepared GLB rendered in Blender Cycles CPU from front, three-quarter
  and side. The two arch planes are aligned, anterior upper teeth sit in front
  of the lower teeth, and the tongue remains inside the lower arch. This is an
  internal-component review, not an assembled facial-expression acceptance.

## Remaining visual gate

Check the assembled native lips at neutral and at 0.2/0.35 opening, from front
and three-quarter views. Only a small portion of the anterior teeth should show.
There must be no exposed gum bar, floating teeth, black rectangular opening or
tooth visibility in neutral. The material and component checks above do not prove
that the final lip deformation is natural.
