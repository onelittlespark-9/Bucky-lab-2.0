# DP foot: use heelward beam geometry instead of a perpendicular beam

The DP route was starting with the beam perpendicular to the receptor.
Much of the long lower leg then projected onto the proximal foot, leaving
a large, nearly uniform high-attenuation area. The DP preset now starts at
10° towards the heel (−10° in the simulator’s signed source coordinates).
The source moves towards the toes, so its beam points towards the heel.
The same angle drives the room light, tube’s-eye and X-ray. No anatomy,
attenuation coefficients, display curves, detector dimensions or default
exposure factors were changed. The field still starts closed and learners
can change the angle; the oblique and lateral presets are unchanged.

The [British Orthopaedic Foot & Ankle Society guide](https://www.bofas.org.uk/hyperbook/radiology/1-radiographic-views)
describes this direction, centring through the third metatarsal base and
expected remaining tibia/fibula overlap. The optional guide follows the
posed atlas: its dashed field uses the foot bones plus 8 mm, and its cross
uses the proximal 4 mm of the registered third metatarsal mesh as an
approximate centring landmark. The guide deliberately excludes the shank
from its footprint, not from the acquisition.

## Evidence and limits

Matched simulation: one shared pose, 240 × 300 mm receptor, identical
220 × 260 mm collimation, 110 cm SID and fixed exposure settings, noise off.
Before display processing, primary log-attenuation above 11 fell from
4,635 to 1,154 rays in rows 195–279 of the fixed detector. In rows 130–194,
the wrong-sign angle produced 3,821 such rays where heelward produced
zero. These are fixed simulator measurements, not a diagnostic metric.
At neutral the foot target fits the receptor, and its centring guide moves
with both the patient and the angled beam. Real browser exposures are
checked at 390 and 1280 px.

The licensed DP reference already in the app was used for visual context.
The change recovers more of the midfoot and proximal-foot outline but
does not fully resolve the rear-foot density or restore fine bone detail
to match the real reference. There is no new ankle/knee articulation or
clinical qualification. The current atlas and DP pose are unchanged.
