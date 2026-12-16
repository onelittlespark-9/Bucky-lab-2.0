# Recorded detector signal

The Radiography review previously showed a relative-fluence proxy before
the grid, scatter and detector electronics. With the actual manual PA
chest setup below, the old readout was 0.019 with and without the grid,
although the detector counts changed.

The replacement reads the same raw recorded detector buffer used to form
the digital image, before display processing. It is a mean over exposed
attenuating pixels only (line integral > 0.05), so a wide field containing
air does not raise the value simply by adding background. A field with no
attenuating pixels shows a message rather than a misleading mean. Counts
include the existing grid transmission, scatter, noise and detector
saturation model. They are uncalibrated, not a clinical EI or a dose.

The readout is available after a preset exposure. Independent manual
practice presents it only after the learner submits their review.
Returning to positioning hides it; no numerical readout appears on
positioning-only preview routes. Technique, DAP, image formation and
the independent critique are otherwise unchanged.

Example, actual browser acquisitions, 70 kVp, 110 cm, 220 × 260 mm
centred field, fixed patient pose:

| Projection | 5 mAs, no grid | 5 mAs, grid | 10 mAs, grid |
| --- | ---: | ---: | ---: |
| PA erect Chest | 191.8 | 120.4 | 240.6 |
| AP supine Abdomen | 46.1 | 27.8 | 55.6 |

Numbers are illustrative model counts per tissue pixel, not recommended
technique or comparable clinical exposure targets. Brightness changed
the displayed chest image but not its recorded counts. The detector
fixture independently checks grid/no-grid, doubled output, the exclusion
of air and unexposed pixels, empty fields and saturation. No source assets
or clinical qualification changed.
