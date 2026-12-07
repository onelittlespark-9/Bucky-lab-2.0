# Finding why the original whole-body skin does not contain bulk tissue

**Offline research only.** This does not change the live workspace, enable
assessment in AP pelvis, or establish a clinical whole-body phantom.

The raw, watertight skin mesh is a thin sheet with two sides, not a solid
soft-tissue envelope. Using only real triangle intersections to block
lattice edges, a flood from outside leaves about 3.43 L of disconnected
material. The apparent interior is part of the exterior-connected space.

## Isolated connection

Restrict the flood to a source-Z slab, changing only the upper bound.
Below 1513 mm it retains about 67.1 L; admitting the layers through
1516 mm drains almost the entire recovered interior back to about 3.28 L.
The lower bound is below the skin across all three runs. The results
replicate across grid spacings and phases:

| Spacing and phase | Raw sealed material | Cap through 1513 mm | Cap through 1516 mm |
| --- | ---: | ---: | ---: |
| 2 mm, .131 | 3.43045 L | 67.1040 L | 3.28271 L |
| 2 mm, .527 | 3.43037 L | 67.0784 L | 3.28388 L |
| 1.5 mm, .283 | 3.43019 L | 67.1028 L | 3.28404 L |

A second walk, from an interior seed rather than the surrounding air,
follows unblocked edges to the anterior border through the lower face
near the nose. Across the grids, the demonstrated route crosses the
anterior region at roughly 18–20 mm off midline, on either side, at source
Z 1515.4–1517.1 mm. A path's highest ascent can be beyond the first
venting edge. This does **not** identify or enumerate every anatomical
opening, classify the nasal/oral airways, or justify plugging the face.
The source skin and all facial openings were left unmodified.

In the bounded control, three separate intervals along an upper-torso
row leave >25 mm of air on each side between arms and trunk. A thigh row
retains >12 mm of medial air. Of 46,107 source bone vertex records
(bilateral scapulae, humeri, hip bones, femora and tibiae, sacrum and
L3), the 1.5 mm mask contains all, and the two 2 mm masks miss two and one
respectively, all on the lateral left hip bone. This sensitivity stays
visible rather than being hidden with dilation.

## Shared acquisition sanity check

The same bounded mask can provide an offline pelvic window with the
same-version bilateral hip bones and femora, sacrum and L3. Only the
window is surfaced. Its artificial superior and inferior caps are
outside the 35 × 43 cm receptor at 110 cm, including stress rotations.
All 11,445 sampled vertices within the extracted window are contained by
the 1.5 mm interpolated envelope. All 4,997,664 edges pair in opposite
directions; 3,331,776 triangles with three components are still far too
many for phone use.

The positioned, smoothed skin enters both the optical renderer and the
existing mesh X-ray projector. Keep geometry, pose, field and settings
fixed within each pair. Replacing the original thin sheet with the
recovered envelope increases the median line integral in a central
50 × 50 pixel patch by 1.395, 1.363 and 1.366 at 0°, +18°, and −18°
respectively. The independently isolated bone contribution is byte-exact.
The proof uses uniform approximate tissue weights, not calibrated
attenuation, a tissue-complete pelvis or a qualified pelvic radiograph.
The production source still truncates inferior anatomy and remains
positioning-only for AP pelvis.

## Reproduce without deploying or downloading in the app

Use the original [BodyParts3D 4.0 IS-A archive](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html).
The required OBJ filenames and SHA-256s are in the audit script. BodyParts3D,
© The Database Center for Life Science licensed under
[CC Attribution 4.0 International](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html).
No raw anatomy or derived mesh is committed. Run from the repository:

```sh
src=/path/to/extracted/native-meshes
out=$(mktemp -d)
c++ -std=c++20 -O3 -Wall -Wextra -Werror scripts/review-native-skin-flood.cpp -o "$out/solver"
python scripts/review-native-skin-connectivity.py "$out/solver" "$src" "$out"
node --max-old-space-size=4300 --import tsx scripts/review-native-skin-pelvis.ts \
  "$src" "$out/1.5-0.283-1513cap" "$out/pelvis"
```

To move toward a usable whole patient, retain the internal air spaces
from matching source anatomy, validate the skull base and airways rather
than cap the head in-app, then reduce the mesh and verify its projected
contour and path lengths before shared articulation or mobile testing.
