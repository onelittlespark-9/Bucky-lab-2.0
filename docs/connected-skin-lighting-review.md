# Connected skin lighting and the fixed lateral-spine arm pose

The skin buffer uses repeated XYZ triples. Welded corner identifiers
were already offsets into those triples, but the lighting pass multiplied
them by three again. It skipped many real neighbours and could transfer
normal values between unrelated vertices. This produced false, pixelated
bumps without any corresponding bump in the patient geometry.

The lighting pass now follows actual triangle edges using the one
correct offset. The existing two passes, weld precision, steep-edge
threshold, matte light and raster resolution stay in place. The fix is
shared across the 3D room and tube-eye skin preview. It changes no
vertex positions, source data, pose, collimation or acquisition physics.

An independent two-island test reproduces the original bug. The updated
normal calculation smooths two non-coplanar neighbours, is independent
of unrelated components, and is invariant to triangle order within
floating-point tolerance. Production comparisons use an identical
patient, detector and technique. They evaluate local red-channel
variation away from the skin silhouette, compare observed silhouette
coverage, and require byte-identical actual X-rays.

The arm shape is a separate source limitation. The selected s1397
manifest provides labelled humerus, scapula and clavicle extents, but
does not supply separately labelled radius, ulna or hands, or a joint
rig verified for this projection. Both lateral spine previews are the
whole source rotated rigidly, not independently posed shoulders and
elbows. The workspace now says not to copy the depicted scan arm setup.
We have not reshaped the visible arm apart from its bones and acquisition
source. A replacement must put the skin, shoulder and elbow/forearm
transforms, and attenuating source on the same verifiable pose; lighting
does not qualify an arm position.

Run `node --import tsx scripts/validate-room-normal-connectivity.ts`.
Build the exact parent and candidate with the same assets, then run
`NORMALS_BASELINE=/path/to/parent/dist node scripts/compare-room-normal-connectivity.mjs`.
