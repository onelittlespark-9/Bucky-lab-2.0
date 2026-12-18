# Contact-aware Knee glide: bounded offline screen

Uses the exact Knee pack and pose transform of production build 370. This
separates bone contact from the previously identified skin fold. No runtime,
acquisition, workflow or underlying anatomy changes. This is not a clinical
movement model.

The femur and patella remain fixed, and tibia and fibula move together. The
screen samples 197 shifts in the tibial frame, up to 4 mm, on a 0.5 mm grid
in the two directions perpendicular to the hinge axis. A candidate must
preserve both neutral proximal-tibia/distal-femur neighbourhood distances
within 1.5 mm and introduce no strict crossing between any moving and fixed
bone. The neighbourhoods use 100 and 107 unique tibial vertices selected
by neutral nearest-vertex distances; their two lower-quartile distances are
5.501 and 7.653 mm. These are mesh proxies, not cartilage thickness or a
clinical threshold. To reject disconnected solutions, each accepted layer
must be reachable from zero shift at neutral under a sampled step bound.
These tests cannot determine penetration depth, coplanar contact, the
correct path between samples, or patellar motion.

An independently calculated 43° rotation agrees with the app's posed
coordinates within 0.15 µm once common AP depth is removed. Without glide
it reproduces 27 strict femur–tibia crossings. At 43°, 9 offsets satisfy both
proximity and clearance, 8 reachable; the smallest sampled offset is
0.5 mm in each direction. At 45°, none of the 81 proximity-preserving offsets
clears the bones. No connected path through the tested angles qualifies.
Reject this limited translation model rather than pulling the bones apart.
A future candidate needs kinematics constrained by source joint surfaces
and consistent patellar and soft-tissue movement. The skin defect was not
modified or presumed corrected by any of these bone-only results.

Reproduce with the normal browser anatomy packs plus NumPy, SciPy and Rtree:

```sh
node --import tsx scripts/export-knee-native-bones.ts /tmp/knee-native
python scripts/review-knee-contact-glide.py /tmp/knee-native
```
