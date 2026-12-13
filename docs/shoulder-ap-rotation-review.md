# AP shoulder: patient yaw is not humeral rotation

The existing rotation control turns the shoulder girdle, upper arm and exterior
together. It does not reproduce the anatomical change between internal and
external humeral rotation. The control now says **Patient rotation**, and the
manual image review reports that it did not assess arm rotation. Centring,
field size, technique, acquisition and practice recording remain available.

This is separate from the adapted shoulder setup and the axial abduction
experiment. It does not add a clinical projection or improve the underlying
skin or anatomy. Profile cues such as the greater tubercle on the lateral
side are used to judge AP external rotation in published work; a whole-patient
yaw should not be used as if it produced that position. See the [original
positioning checklist study](https://pmc.ncbi.nlm.nih.gov/articles/PMC6917377/)
and the [controlled humeral rotation measurements](https://pmc.ncbi.nlm.nih.gov/articles/PMC6525129/).

## Native upper-arm twist screen

After the normal build, run
`OPENBLAS_NUM_THREADS=1 python scripts/review-shoulder-ap-rotation.py`
with NumPy and VTK. The test pins the atlas pack and extracts the same generated
exterior used for optical display and attenuation. A sphere fit to the native
humeral head cap supplies the trial centre. The tangent axis is fitted to four
shaft cross-sections. In the test the humerus rotates rigidly while the four
other source bones, including the scapula, are held still. No CT and no fitted
substitute humerus are involved.

No fixed-bone/humerus surface contacts were detected across the sampled −60°
to +60° range at 5° intervals. The existing skin does not enclose that motion:
it intersects the moving humerus at −10° (100 contacting cell pairs) and at
+15° (49 pairs), relative to this source pose. A smooth medial-to-lateral
skin blend avoids the sampled contacts at ±20°, but intersects the scapula at
−30° (58 pairs). Contact pairs are algorithmic counts, not penetration depths
or clinical limits. These discrete probes do not establish continuous
bony clearance, validate muscles/capsule attachments, or identify named
tubercle surface patches.

A third trial uses a smooth twist from 120 to 208 mm down the fitted shaft
axis, leaving the proximal shoulder exterior fixed. It returns zero exterior–
bone contact pairs at the 13 sampled 10° steps. This is a useful direction,
not a release gate: it does not validate the intervening angles, shell
self-intersection or the captured muscle and capsule attachments. Do not
ship these trial poses. Next, check those constraints and a finite projection
of labelled greater/lesser tubercles and glenoid against separate references.
Test the same transformed tissue in both the room and X-ray paths.

## App regression

The built AP shoulder screen was exercised in Chromium and WebKit at 390 and
1280 px. The test verifies the whole-patient control, the manual exposure's
240 × 300 detector and the independent review wording. Matched mobile
Chromium captures at 0° and 20° returned byte-identical positioning canvases
and radiographs before and after the copy change, with field and technique
held fixed. This verifies that the clarification did not change acquisition,
not that the current radiograph passes a clinical comparison.
