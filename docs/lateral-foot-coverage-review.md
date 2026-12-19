# Lateral foot: heel and toe capture review

A rectangle inset from the detector is not evidence that the ends
of the foot were exposed. The old after-submission percentage reported
100% with a fully open receptor both when the heel ran below the
receptor (row 303.36 at −30 mm patient translation), and when toes ran
above it (row −2.20 at +30 mm). At neutral, the model calcaneus extends
to row 271.97 and the phalanges start at row 29.93.

After the learner submits their independent review, report two checks:
the projected calcaneus and the fourteen phalanges. Use the same
table-seated geometry, source distance and tube angle as acquisition.
Distinguish an off-receptor end (widening the field cannot recover it)
from a fitting end that the sampled collimated field clips. In the
neutral control with an edge at row 258, opening the field restores
459 rays above the numerical attenuation threshold in the heel band.
The phalanges already fit in that field.

This does not certify the midfoot, soft tissue, lateral superimposition
or diagnostic adequacy. It does not change acquisitions, default
positioning, guides, accepted credits, dose or the other foot projections.

## Verification

Use the same Foot pack as build 370 or the regional pack built from the
repository. The numeric check verifies native labels, independent focal
projection at altered pose/angle/SID, and actual captured field samples.

```sh
node --import tsx scripts/validate-lateral-foot-coverage.ts
FOOT_BASELINE_URL=http://127.0.0.1:4180 FOOT_CANDIDATE_URL=http://127.0.0.1:4181 \
  node scripts/validate-lateral-foot-coverage-browser.mjs
```

The browser check runs four paired real exposures per viewport: heel
jaw clipping, both ends within the field, heel off receptor, and toes
off receptor. The learner answers before the new feedback is revealed.
The captured X-rays are required to be byte-identical across builds.
