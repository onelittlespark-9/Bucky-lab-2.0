# 3D room edge sampling

At a 390 px mobile viewport the old room drew one depth sample for each
356 × 281 backing pixel. Oblique skin contours consequently snapped between
fully covered and uncovered pixels. This was separate from the physical
silhouette of the source anatomy, including the flat ends where capture
stopped.

The 3D room now draws four depth-tested samples per logical pixel while
stationary, including on a device with a pixel ratio of 1. CSS size, camera
framing, pointer coordinates and light projection are unchanged. During an
orbit it keeps the lower sampling rate to avoid adding drag cost and restores
finer samples on release, cancellation or capture loss. This isn't a mesh
replacement, a blur of the image, or a change to the tube’s-eye or detector.

Matched Chromium 390 px evidence compared the prior draft with this change:
PA chest, supine AP abdomen, AP pelvis, AP elbow, AP hip and lateral ankle.
The 712 × 562 backing images contain 425–545 logical pixels partially
covered by skin at an edge in these six views. Tube’s-eye preview PNGs and
actual exposed PNGs matched exactly between the two builds in all six cases,
with the same patient and field. Mobile checks verify sampling during/after
an orbit, an unchanged reset camera, and the exterior/internal toggle.

Reproduce the pairs with `scripts/capture-projection-evidence.mjs` and the
interaction checks with `scripts/validate-room-anatomy-browser.mjs`. The
underlying truncated and rigid anatomy, including the abdomen/pelvis lower
edge, remains visible. See [pelvis source review](pelvis-source-coverage-review.md).
