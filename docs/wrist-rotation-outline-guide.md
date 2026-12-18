# Position Fix: lateral wrist rotation evidence

The existing lateral wrist rotation problem has a visible simulated exposure and a worked preset, but formerly did not identify the changing distal radius and ulna outlines. The learner first makes a correction without markers. After revealing the worked comparison, two markers and a side-to-side distance now update as the forearm and hand turn. The guide uses the radius and ulna triangles of the **same supported pose** that produced each captured image. It is unavailable while the current frame recalculates, if source layers are absent, or if either outline at the sampled row is clipped.

The guide takes the midpoints of the projected outer extents at one sampled detector row, 12 detector pixels proximal to the lower of the two projected distal tips in this model. It is not the distal radioulnar joint space, a carpal alignment measurement, or a clinical threshold. The learner still needs to compare the carpal outlines. The model's worked 0° preset is not claimed to minimise this measurement over all angles or constitute a true lateral in practice. No grading change.

| Exercise adjustment | Outline-midpoint distance (simulated detector mm) |
| --- | ---: |
| Turn farther in the wrong direction (−23°) | 14.47 |
| Starting error (−19°) | 12.88 |
| Partway toward the worked setup (−9°) | 8.61 |
| Worked setup (0°) | 3.68 |

The dose/technique, collimation, tabletop support, exposure image and Radiography entry state are unchanged. Eight matched baseline/current frames across the wrist rotation and centring cases give identical pose arrays, detector masks, primary line integrals and greyscale bytes. The new numerical check verifies the named labels, sampled row, clipping and directional comparison. The existing phone and desktop Position Fix browser gate exercises the reveal, wrong turn, intermediate turn, clipping and worked setup, without adding another case.
