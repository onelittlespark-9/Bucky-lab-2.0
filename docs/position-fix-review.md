# Position Fix: interactive correction exercises
Find **Learning → Positioning & practical skills → Position Fix**.
Six cases separate lateral knee rotation and beam-angle errors, lateral
wrist rotation and centring, and ankle mortise rotation and centring.
Learners try a correction and can check it before opening the worked
setup. The response compares controls to the model example, not to
a clinical pass threshold. The optional worked knee view shows sampled
femoral contour extrema as overlay dots, not annotations embedded in
the source detector image.

Dragging the image moves the projected patient geometry in the two
detector-plane directions. Native sliders and increment buttons offer
the same inputs. The axial scale means cranial/caudal for knee/ankle
and proximal/distal for wrist; the wrist asset's displayed distal axis
is opposite. In-plane left/right is not an anatomical medial/lateral
translation in a lateral projection. The rotation control rotates the
whole registered limb; tube tilt moves the projection, not the bones.
The preset field, exposure and source are otherwise held still.
A worker renders actual detector rays off the UI thread; images are
never shifted or rotated as bitmaps. The simulated frames suppress
random noise so the positioning comparison stays legible. Opening
Radiography starts a fresh case with closed jaws and no practice credit
from the exercise.

The model's sampled posterior condylar split decreased from 15.99 to
0.59 mm in the rotation example; the sampled inferior split decreased
from 11.60 to 0.46 mm in the tube-angle example. Angle-only adjustment
left the posed bone buffer identical. Every case changed at least 500
actual detector samples without changing the field. All three source
regions retain their existing anatomy and licence. The comparison
is educational, not independent clinical qualification. Primary
positioning evidence: [knee positioning](https://pmc.ncbi.nlm.nih.gov/articles/PMC8501547/),
[forearm rotation](https://pmc.ncbi.nlm.nih.gov/articles/PMC8017069/),
[ankle mortise evaluation](https://pmc.ncbi.nlm.nih.gov/articles/PMC3478506/).

Run `node --import tsx scripts/validate-position-fix.ts` after generating
the anatomy. Run `node scripts/validate-position-fix-browser.mjs` against
the production bundle for phone and desktop, live controls, reset,
match-to-worked image, hidden-until-revealed overlays and a fresh
Radiography handoff.

## Lateral wrist centring: measured worked comparison

After revealing the worked correction, a blue dot marks a model
midcarpal estimate and a white cross marks the fixed exposure field
centre, on both the learner's live frame and the worked frame. The dot
is the projected midpoint of the posed lunate and capitate
bounding-box centres (native TA2 1252 and 1258, respectively; see
[Terminologia Anatomica](https://cdn.dal.ca/content/dam/dalhousie/pdf/library/FIPAT/TA2/FIPAT-TA2-Part-2.pdf#page=28)).
It is not a visible joint-line coordinate or a measurement of a
clinical wrist. The explanation and detector-plane distance stay hidden
until the worked correction opens. The distance reflects actual
re-rendered frames, not the slider displacement alone.

In the 110 cm SID held-field lateral case, the distance dropped from
63.49 to 4.54 mm when the original along-arm offset was removed.
A full offset in the other direction puts the landmark on the opposite
side of the field. The adjustment still translates the same whole wrist
and forearm, without re-angling the tube, rotating the limb or changing
the exposure field. The wrist rotation case is separate and gains no
lateral-alignment overlay or clinical pass threshold.

The pinned predecessor and this update produced byte-identical
radiographs, primary attenuation, posed coordinates and field masks
for all twelve fault/worked frames. The 390 px touch and 1280 px
desktop checks verify hidden landmarks, registered marks on both
images, a partial correction reducing the measured distance, reset and
the same fresh handoff to Radiography across the six cases.

## Lateral knee: separate the two measured gaps

After the worked correction is revealed, compare the live gap and the
worked gap in detector-plane millimetres. In the rotation case, two
vertical dashed guides isolate the side-to-side (posterior) offset. In
the tube-angle case, two horizontal guides isolate the height
(inferior) offset. The image and guide positions come from the same
worker response. On the nominal field the original 16.0 mm horizontal
and 11.6 mm vertical gaps become 0.6 mm and 0.5 mm in the respective
worked images. The measurements are model comparisons, not patient
distances or criteria for repeating an examination.

The comparison remains hidden before reveal. While an updated live
image is rendering the measurement shows “updating…” and Check my
correction is disabled. The same image still supports dragging and
keyboard adjustment; no changes were made to detector physics, source
geometry, grading tolerance or the Radiography handoff.
