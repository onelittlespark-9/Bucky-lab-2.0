# Axial shoulder: source registration and an intermediate-pose rejection

This is offline work toward a real shared anatomical axial projection.
It adds **no** selectable exposure, qualification or release change.
Neither the Garth schematic nor the separate tilted-receptor geometry
exercise substitutes for a true axial radiograph.

## What now matches

The existing left Shoulder and Humerus packs are credited to Data Value
Consulting / Z-Anatomy / BodyParts3D, CC BY-SA 4.0. Their pinned scapula,
clavicle, humerus and glenohumeral capsule triangles match point for
point after a single translation of **(+48, −160, +2) mm** into the
Shoulder frame. The Humerus pack adds its native left radius and ulna
in that same frame. This is not an independently fitted forearm or
permission to assume a valid shoulder joint. The audit models only a
rigid trial within this exact source; no unrelated volume is used.

From 342 source vertices on the medial/superior cap, a sphere fit gives
a 22.10 mm radius with a 3.10 mm 95th-percentile residual. That is a
test pivot, not a validated anatomical centre. One transform carries
the humerus and translated forearm for each trial angle.

## Why a static endpoint is insufficient

At sampled 0°, 20°, 45°, 60°, 75° and 90° in the source’s lateral
abduction plane, two independent ray directions count vertices inside
the opposing closed humerus/scapula mesh. Numbers below are confirming
sample counts, not a clinical threshold or a penetration depth.

| Trial | 0°, 20°, 45° | 60° | 75° | 90° |
| --- | ---: | ---: | ---: | ---: |
| Fixed scapula/clavicle, humerus in scapula | 0 | 1 | 16 | 0 |
| Existing chest girdle fit reused, humerus in scapula | 0 | 0 | 7 | 14 |

The reverse scapula-in-humerus test also finds sample overlap. Both
trials are rejected: a clean-looking fixed-girdle endpoint hides a
mid-motion crossing, and borrowing the chest transforms moves rather
than resolves it. A zero count in this sampled test does not prove
surface separation. The next prerequisite is a source-fitted shoulder
chain with continuous bony clearance, registered soft tissue,
and matched receptor geometry and images before any launch.

Run `python scripts/review-axial-shoulder-source.py` from a checkout
with the generated anatomy and the existing NumPy/SciPy environment.
It checks the file pins, topology, analytic box parity and both trials.
The report marks all results as offline and not release-eligible.
