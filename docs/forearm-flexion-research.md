# Lateral forearm articulation: research preview only

The lateral forearm preset describes a 90° elbow bend, but the released
simulator rotates the intact, straight atlas forearm. The
[Dartmouth radiography protocol](https://geiselmed.dartmouth.edu/radiology/wp-content/uploads/sites/47/2025/12/DX-Protocol-2025-Updated.pdf#page=16)
shows the flexed lateral relationship, and the
[University of Missouri positioning guide](https://umsystem.pressbooks.pub/proceduresrev/chapter/forearm/)
includes both wrist and elbow in the field.

This branch adds an opt-in **development-only** motion experiment. The
radius, ulna and wrist stay in the detector plane while the upper arm
rotates as one bone around a fitted epicondylar axis. Nearby tissue is
blended around the same axis, with one shared surface for positioning and
attenuation. The fitted axis is specific to these meshes, not an anatomical
measurement. The anatomical coverage test takes the distal humeral section
from the native shaft coordinates before bending; a world-coordinate cut
after bending incorrectly included the upper humerus outside the field.
The existing equipment contact solver still uses the full posed mesh.

## Why it is not enabled in the normal simulator

At a commanded 90° the nearest sampled humerus/radius pair is over 18 mm
apart, compared with about 5 mm in the straight source. The humerus/ulna
samples remain adjacent. A nearer fitted axis also introduced problems at
other angles or required an implausibly different axis, so there is no
validated whole-range joint fit. The proximal upper arm is also too thin:
the forearm pack lacks much of the upper-arm muscle context. An apparently
successful exposure cannot resolve either issue. Leave practice credit and
clinical qualification disabled in this preview.

The check covers rigid bone geometry, sampled internal/skin containment,
a closed shell, the distal-humerus field, shared detector clearance over
90 bend/yaw combinations, and changed X-ray attenuation with the same
field. It records the failed joint fit rather than declaring anatomical
validation. The normal app, including production even with the review
query present, does not expose the review control or change the default
lateral forearm pose.

## Reproduce

After generating the anatomy assets, run
`node --import tsx scripts/validate-forearm-flexion.ts`. To exercise the
real development-only room and acquisition at mobile and desktop widths,
run `FOREARM_REVIEW=1 BUCKY_DEV=1 node scripts/validate-distal-arm-table-browser.mjs`.
A local Vite dev server exposes the opt-in by URL query
`?forearmReview=1`, then Radiography → Forearm → Lateral. For the regular
built workspace, run the same browser test without those flags.
