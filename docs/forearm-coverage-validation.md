# Forearm AP and lateral receptor coverage

The 24 × 30 cm default receptor clipped part of the proximal carpal row and left too little distal humeral context with the current adult atlas. This batch changes just the forearm presets to a 30 × 40 cm physical receptor, not a post-render image resize. The room, tube’s-eye, manual collimators and actual X-ray use that same receptor. The field still starts closed. This teaching receptor is sized for the simulated adult source, not a universal clinical prescription.

The optional coverage aid now projects the complete radius and ulna, the proximal carpal row, and the first 32 mm of distal humerus from the same patient pose, with an 8 mm teaching margin. It follows positioning, tube angle and SID; it does not alter the exposure or certify the elbow pose. The learner can deliberately clip either end during manual practice. [University of Missouri clinical preceptor guide](https://umsystem.pressbooks.pub/proceduresrev/chapter/forearm/) supports checking both joints and distal humerus.

| View | Measured target height | Tissue pixels in the new field outside the previous receptor, superior / inferior |
| --- | ---: | ---: |
| Forearm AP | 320.2 mm | 733 / 901 |
| Forearm lateral | 327.2 mm | 858 / 684 |

Run `node --import tsx scripts/validate-forearm-coverage.ts` after the anatomy assets are generated. The test compares the two physical fields at the same source geometry, verifies both ends carry attenuation, and checks translations and magnification. The larger receptor exposes additional original geometry; no new source bones are added. Mobile captures compare before and after for both forearm views and preserve wrist, hand and hip controls.

**Remaining limits:** the atlas forearm is rigid; the lateral turns the source but does not articulate the elbow to 90° or independently pronate/supinate the radius. This is a field-coverage correction only. It does not qualify either image clinically, correct forearm/carpal fit, or solve the separate hip surface issue.
