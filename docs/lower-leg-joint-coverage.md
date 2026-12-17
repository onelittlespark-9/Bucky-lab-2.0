# AP and lateral lower leg: separate knee and ankle feedback

The old 80%-of-receptor teaching window could read 100% captured even
when it clipped native bone at the ankle and part of the knee-end
region was already off the detector. Opening the field fixed the
first problem but not the second. Generic percentage feedback was
therefore misleading on these two projections.

After an independent manual review, the new feedback checks both
joint-end regions separately. The knee proxy uses the distal 25 mm
of the registered femur, patella, and proximal 25 mm of both lower-leg
bones. The ankle uses the distal 25 mm of both bones and the talus.
The projection follows the same supported rigid pose and beam as the
exposure; triangle intersections at each band boundary are included.
The check separates bounds beyond the receptor, bounds excluded by
the jaws, partial clipping, and covered bounds. Coverage uses the
footprint of the detector samples actually collected by the field.
The 25 mm windows and bounding rectangles are simulation proxies,
not clinical margins, clinical adequacy, or evidence of articulation.

At neutral, with the existing +6 mm model start, 110 cm SID and
350 × 430 mm detector, the old centred teaching window covers
100% of itself. The same rays with the full field show:

| View | Knee proxy top relative to detector | Ankle proxy lower edge | Additional attenuating cells inside ankle bounds |
| --- | ---: | ---: | ---: |
| AP | −36.55 mm | 426.49 mm | 3,060 |
| Lateral | −25.90 mm | 427.43 mm | 2,944 |

Primary attenuation is unchanged on all common cells. When moving
the same model to −32 mm, the knee proxy fits but the ankle goes off
the detector. This is a controlled witness, not a suggested patient
adjustment. No defaults, visible pose, acquisition, grading,
two-field workflow or practice-credit rules change. The existing
optional positioning guide is still approximate.

Run `node --import tsx scripts/validate-lower-leg-joint-coverage.ts`
on generated assets. With the exact candidate and baseline running,
`BASE_URL=... LOWER_LEG_BASELINE=... node
scripts/validate-lower-leg-joint-browser.mjs` verifies independent
review and matched baseline X-rays in both projections at 390 and
1280 px. The numeric witness independently verifies the half-mm
sample rule at a field edge.
