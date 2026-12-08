# AP supine abdomen: preserve contrast through the detector

In the registered s1397 AP supine abdomen, the old broad-scatter
source `1 - exp(-tau)` remained near one through the most attenuating
paths. At the simulated detector this created an almost uniform
scatter floor across the interior and bright artificial bands near
the collimation margins. The central bony column and lateral
soft-tissue/gas patterns were difficult to distinguish.

For this source and projection only, the detector now uses the existing
transmitted single-scatter approximation `tau * exp(-tau)`. This
integrates a same-path attenuation factor before and after an interaction
and then applies the existing broad spread. It is a teaching
approximation, not a clinical scatter model or dose calibration. The
primary ray calculation, density grid, patient, source/receptor
geometry, collimation, grid setting, image-processing curve, detector
noise model and expected output dimensions did not change.

## Matched evidence

For 73 kVp, 25 mAs, 110 cm, grid on, 280 × 430 mm and the exact same
registered neutral position, sampled detector rectangles covering the
central bony column and a lateral abdominal window had:

| Metric (difference of medians) | Prior | Updated |
| --- | ---: | ---: |
| Noise-free detector line-signal separation | 0.045 | 1.308 |
| Rendered grey-level separation, on scale 0–255 | 12 | 74 |

The unchanged primary separation is 1.388. At these settings the
updated model retains about 94% of that separation before noise, versus
about 3% before. The sample rectangles are not independently labelled
organ contours. Collimation leaves the common primary rays exact and
scatter zero outside the open jaws. The same central sample shows
about twice the median log-signal fluctuation at 6.3 mAs as at 25 mAs.

This does not qualify bowel gas, organ margins or psoas visibility
against a clinical reference, and it cannot restore the source-limited
inferior anatomy. Review criteria and the manual learner's independent
judgement stay in place. No new tissue or marks are drawn on the image.

Run `node --import tsx scripts/validate-abdomen-scatter.ts` on generated
assets. With exact parent and candidate production builds using the same
assets, run `ABDOMEN_SCATTER_BASELINE=/path/to/parent/dist node scripts/compare-abdomen-scatter.mjs`.
The browser gate compares both room views and the radiograph in abdomen,
pelvis and lumbar spine on mobile and desktop, and exercises closed
jaws and independent image review on the abdomen.
