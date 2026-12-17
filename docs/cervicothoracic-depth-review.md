# Lateral cervical C7–T1: isolate source coverage and lateral depth

Offline only, pinned to the live source at `fcb82c741eccb318b72b18dff81f0ecdcbff133f`. Use a prepared checkout, then run `node --import tsx scripts/review-cervicothoracic-depth.ts /tmp/cervical` to produce the three matching-pose PGMs and a numeric report. This uses the existing permitted, co-registered patient in the radiography workspace. It neither adds a CT path nor changes the app.

## Reproducible endpoints

- The cervical pack covers native slices 140–272. T1's source label box is on slices 172–189; C7 is 177–197. The independent thoracic pack supplies only label-box coordinates for T1. Every raw grid byte in slices 170–199 (1,536,000 bytes) matches between packs; no source graft or substitution in the image.
- At the supported neutral lateral pose, project all corners of the native C7 and T1 boxes. The boxes fit inside the fixed field, with nearest edges 27.97 mm and 7.23 mm from the jaws respectively. This is a pose-specific numerical coverage check, not a clinical adequacy statement about anatomy between the boxes.
- Use the same detector geometry, transform, noise-free beam and display for all renders. Counterfactual diagnostic copies retain the whole native X band for C4/C6/C7/T1 plus either 16 or 8 source voxels on both sides, replacing only more lateral source samples with air. These are sensitivity controls, not candidate anatomy; they remove tissue indiscriminately and cannot identify a particular muscle or bone.

The table shows median **unscattered primary counts in simulator units**, before noise and display, in a 21 × 17 pixel rectangle at each projected source-box centre.

| Level | Whole patient | 16-voxel pad | 8-voxel pad |
| --- | ---: | ---: | ---: |
| C4 control | 0.315 | 104.889 | 272.117 |
| C6 | 0.142 | 42.977 | 262.313 |
| C7 | 0.292 | 88.382 | 463.792 |
| T1 | 0.222 | 81.395 | 295.500 |

At C7 and T1, median raw line attenuation drops from 11.669/11.944 to 5.957/6.040 with the wider retention band. The lateral source-depth burden is measurable **before** detector processing; both images stay in field. On visual comparison the test images show less superimposed density, but are anatomically invalid. In the same sample boxes the final image grey spreads change from 21/17 to 36/18 levels (wider band). A larger spread is not proof of a resolved joint, and C4 also loses substantial attenuation. These tests therefore do not prove an isolated shoulder landmark or rule out detector and display contributions; they show that neither a cropped T1 nor only post-processing can explain the simulation's weak junction.

Next verify native shoulder/upper thoracic structures and source posture independently, then simulate valid repositioning or a separate clinically sourced complementary view only if skin volume, scapulae/clavicles, proximal arms and measured rays can move together. Do not ship either ablation, brightness compensation or a made-up cutoff for clinical adequacy.
