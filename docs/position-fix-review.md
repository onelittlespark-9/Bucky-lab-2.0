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
