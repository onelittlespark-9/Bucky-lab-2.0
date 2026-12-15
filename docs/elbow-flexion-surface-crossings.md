# The elbow exterior can be watertight and still fold through itself

The live elbow uses a stepped envelope. [Draft #50](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/50) improves the neutral shell with interpolated geometry and retained source tissue, but uses the same approximate hinge and blend. Its previous topology and sampled source-containment checks did not test nonadjacent exterior triangles for self-crossing at each pose. Test the exact live source `f21705d42898bebf3adaa84f6f693fbcda01e23f` against the exact historical #50 head `ee8b95d33581b8c796dc48b3f39beb52e1faa3b1`, not an adapted reimplementation. The exporter pins the elbow pack digest and verifies that the posed bone and muscle vertices are byte-identical at every frame.

| Tested lateral bend | Live crossed pairs | Draft #50 crossed pairs |
| --- | ---: | ---: |
| 90° (axial 0° or +17°) | 0 | 0 |
| 91°, 92°, 93° (axial 0°) | 0 | 0 |
| 94° | 32 | 40 |
| 95° | 52 | 100 |
| 100° | 128 | 184 |
| 115° | 279 | 417 |
| 130° | 380 | 511 |

Neutral AP, neutral lateral and tested lateral 20°–80° poses were also clear in this screen. Both shells appear closed and connected by edge incidence in every tested pose. The live shell has 65 nonmanifold edges already in neutral; the 44,068-triangle #50 shell has zero. That difference does not prevent the fold from appearing in both at the first tested failing integer angle, 94°. At that pose the exterior still had minimum detector-coordinate depth +5.95 mm live and +8.01 mm in #50. This symptom is not the exterior passing behind the detector plane in that setup.

The algorithm counts a nonadjacent pair when a finite edge strictly crosses the interior of another face. Shared-vertex pairs, tangencies, endpoint-only and coplanar contacts are excluded. The counts use different tessellations (16,464 vs 44,068 faces), so they are not a severity comparison. No findings establish clinical angles, real range of motion, joint alignment, detector-system clearance, bone collisions, complete source containment, or continuous safety at or below 93°. This finding does not explain contour notches at the usual 90° pose. It does reject using #50's 100° cap as an intersection-free guarantee. A revised shared exterior deformation needs to preserve attached internal structures and pass a dense contact and containment screen before changing the app. No surface or exposure changed here.

## Reproduce

Install this repo's Node dependencies and NumPy/SciPy for the offline screen. Check out the two exact source revisions in separate pristine worktrees, with dependencies resolvable from both. Use the registered elbow mesh pack whose digest the exporter verifies.

```sh
node --import tsx scripts/export-elbow-surface-crossings.ts <draft50-worktree> <main-worktree> <elbow-left.bin> <output-dir>
python scripts/review-elbow-surface-crossings.py <output-dir>
```
