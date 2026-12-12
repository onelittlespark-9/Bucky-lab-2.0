# Left oblique foot: registered centring and coverage

The old guide was an 80%-of-receptor rectangle translated with the patient;
it treated the centre of that rectangle as the centring target. At the neutral
pose the source estimate is detector (119.0, 159.7) mm, rather than the detector
midpoint (120, 150) mm. The old box also ends just before the modelled heel.

For Oblique only, derive the centring cross from the proximal 4 mm of the
registered third metatarsal. Draw the bounds of the same posed foot bones,
excluding the tibia and fibula, with an 8 mm teaching margin. Use the focal point,
SID, tube angle and existing tabletop support from the actual acquisition. The
cross is a model estimate of the base, not a segmented articular landmark.
The guide only appears on request in positioning; independent manual practice
reveals its measured offset, coverage and off-receptor warning only after the learner submits a review.

A physically reachable malposition (+15° rotation adjustment, patient +24 mm
horizontal and −28 mm vertical, 125 cm SID, −10° tube angle) puts the bone outline
at detector row 308 mm on a 300 mm receptor. The old rectangle reported 100%
coverage with the full receptor; the projected target reports 93.6%. Opening
the shutters cannot recover the off-receptor heel. In a separate centred
70 × 70 mm exposure, the new guide records 14.1% of the target rectangle
captured; this is not the percentage of diagnostic anatomy shown.

The [British Orthopaedic Foot & Ankle Society views guide](https://www.bofas.org.uk/hyperbook/radiology/1-radiographic-views)
describes an oblique example centred at the third metatarsal base and discusses
which midtarsal joints it can show. This change does not choose a universal
technique, change the atlas pose or exposure, or establish that the model has
comparatively realistic joint spaces. DP and lateral behaviour are unchanged.

Verification: `scripts/validate-foot-oblique-field.ts` independently projects the
landmarks in five poses and checks a true off-receptor heel; the browser check
moves and exposes the foot at phone and desktop sizes, checks the visible warning
and requires independent PLATECAANN before showing the centring evidence.
