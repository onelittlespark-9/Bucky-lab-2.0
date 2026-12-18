# Baseline Knee flexion: separate deformation and bone faults

Offline audit of build 370 at `da2df9680e18580f20436b5fb57fdeab5afb0aaa`,
using the hash-pinned Knee mesh and the exact shared pose implementation.
This is not a clinical angle limit, release, or validation of the default pose.
The previous donor-skin transfer in #142 remains rejected.

For a neutral position relative to the hinge, r, with unit axis a and distal
direction d, the blend is t = clamp(0.5 + dot(r,d)/80,0,1). Differentiating
the position-dependent rotation and using the rank-one determinant identity
gives 1 + F * 6t(1-t)/80 * dot(d,cross(a,r)), with F in radians.
Central finite differences match the analytic values at each layer's lowest
sampled coefficient, evaluated at five poses. Rigid parts have determinant
one, but this cannot guarantee clearance between parts.

* A skin edge-midpoint witness reaches zero determinant at 42.348° of model
  control. The earliest sampled internal tissue witness is at 50.611°.
  Vertices, edge midpoints and centroids were sampled; neither number is an
  exhaustive surface threshold.
* Strict triangle tests found no skin self-crossing at 43°, but 59 skin pairs
  at 60° and 403 at 90°. They separately found 27 distal femur / proximal
  tibia crossings at 43° where there were none at 42°. A 0.1° screen in that interval found none
  at 42.5° and 12 at 42.6°. Tibia / fibula source
  overlap was already present at neutral and remained at 192 pairs in the
  checked poses. Each distal bone moves rigidly; that pre-existing pair does
  not by itself diagnose the flexion defect.
* From 0° through 110° in one-degree increments, two orthogonal parity rays
  checked 10,019 bone vertices, deduplicated within each registered layer. The first new
  escape relative to neutral was one fibular vertex at 98°. Strict triangle
  testing found 30 skin / fibula crossing pairs there versus zero at 97°.
  These figures are different from #142's one-direction, joint-band-only,
  non-deduplicated records and must not be compared as like-for-like counts.

A cosmetic neutral contour fit cannot fix either the nonrigid skin fold or
the separate femur/tibia overlap. Test a contact-aware joint path first, then
a shared exterior/internal deformation with positive orientation and no new
strict intersections. Preserve same-pose imaging and source attribution; no
motion limits, images, validators or app code were changed.

## Reproduce

After preparing the usual browser anatomy packs:

```sh
KNEE_FLEXION_AUDIT_DIR=/tmp/knee-poses node --import tsx scripts/review-knee-flexion.ts
python scripts/review-knee-flexion-crossings.py /tmp/knee-poses
KNEE_FINE_SCREEN=1 KNEE_FLEXION_AUDIT_DIR=/tmp/knee-fine node --import tsx scripts/review-knee-flexion.ts
python scripts/review-knee-flexion-crossings.py /tmp/knee-fine
```

The second script needs NumPy and Rtree. It excludes coplanar intersections,
boundary-only touches, and faces sharing a vertex, and counts pair crossings,
not penetration depth. Typecheck and both analytic/geometry scripts were run.
