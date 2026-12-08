# Adapted hip: detector-surface shading

The horizontal-beam hip's overhead diagram already used smooth normals.
Its detector surface used a flat normal per triangle, amplified by a
160 × 180 display grid. That made the same registered skin look faceted
when the optical panel was enlarged. This was not an X-ray image defect.

The detector preview now uses the same connected vertex-normal smoothing
and broad matte light as the room. It caches the native atlas normals and
turns them into the current detector basis without applying any translation
to directions. The panel uses 300 × 240 optical samples while retaining
the same physical 30 × 24 cm bounds and focal point. Working arrays are
reused across trolley and detector adjustments. The source triangles,
patient placement, plan, ray obstruction check and AP hip acquisition
are unchanged. The adaptation is still positioning-only.

The regression constructs a flat-matte control at the same sample
density. Across both sides in the centred setup and with 15° trolley
rotation plus displaced equipment, the occupancy and depth arrays match
exactly. The p95 interior red-channel second differences are `8→4`,
`8→4`, `7→4`, and `7→6`, respectively (40% reduction in the mean
of those four values). The test independently transforms the normals as
unit offsets on the posed source and verifies every position. This is
smoother lighting and sampling, not a geometry remodel or evidence of a
clinically realistic radiograph. The rigid partial atlas still ends
abruptly in places.

The production-browser comparison captures both sides at 390 and
1280 px and checks that their overhead diagrams, obstruction readouts,
and the standard AP hip tube-eye and exposure canvases exactly match
the parent build. To reproduce, build both revisions with identical
prepared source assets and run:

```sh
HIP_OPTICAL_REFERENCE=/path/to/parent/dist node scripts/compare-adapted-hip-optics.mjs
```
