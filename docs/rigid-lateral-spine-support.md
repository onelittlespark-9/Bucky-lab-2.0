# Rigid lateral spine: support the same patient seen and exposed

The registered lumbar and thoracic lateral poses could intersect the
table after the contextual exterior's coordinate frame was fixed. In
the original neutral poses, the contextual surface reached depth
−107.40 and −101.40 mm within the tabletop footprint respectively
(the tabletop front is −1 mm). A local centring band was being treated
as a contact constraint for the whole patient. The detector also
discarded attenuation behind its plane.

The AP, upright cervical and unrelated projections are unchanged.
For these two side-lying projections only, the solver checks the
same finite tabletop and receptor housing that the room draws.
It clips triangles to each footprint before finding the nearest depth;
an edge can cross a support even if all three vertices are outside it.
It also bounds the actual trilinear attenuation support from the
source grid by one voxel around each contributing node. A single
rigid depth offset keeps both optical surfaces and the density source
in front of their respective boundaries. Collimator position, angles,
shared yaw, in-plane shifts, SID, technique and the density values do
not change. One millimetre is a numerical clearance, not a prescribed
clinical setup. The tabletop stays the same when viewing internal
anatomy in these two projections.

| Neutral matched result | Lumbar lateral | Thoracic lateral |
| --- | ---: | ---: |
| Rigid correction toward tube | 111.92 mm | 102.50 mm |
| Rays whose log attenuation changed by > 0.25 | 73,474 | 68,541 |
| Rays newly above 0.05 log attenuation | 2,511 | 3,983 |
| Mean central 60 × 60 ray log attenuation | 7.15 → 8.90 | 5.77 → 7.11 |

These comparisons use a centred 240 × 360 mm field. Increased
object-to-receptor distance changes magnification as well as restoring
previously truncated ray paths. These counts do not label particular
anatomical structures. The grid bound is independently reproduced by
iterating source voxels. Five rotated/translated poses per region and
the finite-footprint edge case are checked; optics and attenuation
align to the same corrected pose. Browser checks compare actual 3D,
tube-eye and exposure canvases on mobile and desktop, re-expose
after repositioning, and check that lumbar AP and upright cervical
lateral remain byte-exact.

At preset exposure the current detector still washes out vertebral detail,
especially through the thicker corrected lateral path. This is not an
image-quality pass; inspect scatter and vertebral detail separately.
The source still cannot adjust the patient's limb or spinal joints.
For clinical comparison, require a realistic side-lying pose,
appropriate centring and level coverage, and an independent image
reference. Existing assisted and manual review paths are not upgraded
or otherwise changed.

Reproduce with `node --import tsx scripts/validate-rigid-spine-support.ts`.
Build both revisions with the same assets, then set
`SPINE_SUPPORT_BASELINE=/path/to/parent/dist` and run
`node scripts/compare-rigid-spine-support-browser.mjs`.
