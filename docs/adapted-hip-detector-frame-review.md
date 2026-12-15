# Horizontal-beam lateral hip: finite detector-frame audit

An offline prerequisite for acquisition, not an exposure, a new anatomical source, or clinical validation. Tested on the existing atlas pack at main `f21705d42898bebf3adaa84f6f693fbcda01e23f`. Related draft #44 measures trolley deck and opposite femur intersections in setup mode, not attenuation.

## Geometry and result

With the matching Hip and Femur regional packs present, run `node --import tsx scripts/review-adapted-hip-detector-frame.ts`. The script pins both published pack byte hashes. It compares the same positioned femur in both detector frames with independent finite focal-spot-to-receptor triangle intersections. The femur must lie wholly between source and panel for each test. It samples 1,462 panel cell centres for each of four setups (left/right, centred/shifted), and compares the outer chord only. This is not a joint-space, soft-tissue or image-realism test.

| Setup, each side | Bone-hit cells sampled | Max legacy chord error | Max projection-only error | Max corrected error |
|---|---:|---:|---:|---:|
| Model focal spot centred | 168 | 0.00003 mm | 0.00003 mm | 0.00003 mm |
| Finite spot offset 63.2 mm across, 35 mm vertically | 154 | 66.24 mm | 0.608 mm | 0.000031 mm |

The unmodified projection assumes a centre-located focal spot. The test-only shear `x'=x-sx*z/sd; y'=y-sy*z/sd` reproduces the actual cell intercept but leaves the old ray-length multiplier wrong. The true-to-old ratio is `hypot(1,(px-sx)/sd,(py-sy)/sd) / hypot(1,px/sd,py/sd)`, for a cell at panel coordinate `(px,py)` and the focal spot at `(sx,sy,sd)`. This derivation does not license post-processing a general multi-material image: a future implementation must use the true length before spectral attenuation and keep beam aperture, finite equipment, acquisition, and visible anatomy in one frame.

## Articulation still required

The Hip and Femur packs share the exact left femur, hemipelvis, hip capsule and knee capsule triangles after a single `(0,-240,-2)` mm translation (5,328 / 336 / 300 / 450 faces). The shipped bilateral hip includes both femora but no tibia or fibula. The project's pinned source index (`ac52bab01f467660d90e9d846398cba278dae59f`, Git blob `0dd567ae92268daa59fb232b07467de93e9011d4`) lists right and left patella, tibia and fibula. A listing does not establish independent anatomy, joint fit, or soft-tissue motion. The matching left/right result is not independent validation from two patients. Do not cross-graft a separate pack shell or enable the adapted exposure: first validate both opposite-limb poses, collision, continuous soft tissue and projected overlap with the same optical and acquisition state.
