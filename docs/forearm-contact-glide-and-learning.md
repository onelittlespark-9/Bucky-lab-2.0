# Forearm review: receptor cutoff and an offline elbow-motion screen

## Learner case

The PLATECAANN knowledge check compares two AP exposures of the same
forearm using the registered regional mesh, 300 × 400 mm detector,
57 kVp, 3 mAs, 110 cm and no grid. The original moves the patient 75 mm
towards the top of the receptor; the corrected acquisition recentres
the patient. The full detector is illuminated in both renders. There
is no crop, fixed picture or additional data source. The full panel is
a controlled exercise variable, not recommended clinical collimation.
The upper shaft can reach the top in the corrected view too; the elbow
joint itself is now within the receptor. Learners commit to a diagnosis
of the positioning problem and a correction before opening the pair.

## Native lateral elbow flexion remains offline

The [pinned DVC source](https://github.com/lucgrn3/anatomy-models/tree/ac52bab01f467660d90e9d846398cba278dae59f)
and exact regional pack are verified before loading. This version
screens translations, not another fixed-rotation trial. The native
radius and ulna translate and rotate together, maintaining their
relationship. Every 5° step tests 1,307 translations on a 0.5 mm grid
within 4 mm length and 1.5 mm across the source X axis. The path
must connect back to the neutral neighbourhood (within 1 mm),
and consecutive accepted samples may differ by at most 1.25 mm.
VTK rejects intersecting triangle pairs. Two source-fiducial patches
require the lower-quartile distance to sampled native bone surfaces
to stay within 2 mm of neutral. These are proximity proxies, not
cartilage, attachment mechanics or clinical joint space.

| Rotation direction | Last connected sample | First rejected sample | Why the latter fails |
| --- | --- | --- | --- |
| Positive | 30° | 35° | No tested translation preserves both proximity witnesses |
| Negative | −20° | −25° | Proximity can be retained, but every such trial intersects bone |

Neither 90° endpoint passed. These are relative rotations in the
source frame. Sampling rules out the tested bounded family, not every
possible elbow path, and connectivity at test points does not certify
interpolated motion. No capsule/skin path is qualified and no rig or
runtime lateral anatomy changed.

From the repository, with Python, Numpy, SciPy and VTK installed, run:

```sh
python scripts/review-forearm-contact-glide.py /path/to/pinned/assets > contact-glide.jsonl
```

The asset directory contains `forearm.bin`, `forearm.json` and the
pinned source `index.json`; all three expected hashes are in the script.
No mesh or derived pose is included in the repository.
