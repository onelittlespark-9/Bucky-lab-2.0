# AP abdomen: trace lateral iliopsoas contrast to the primary rays

The live s1397 abdomen contains the original source-grid values at all
12,501 left and 12,065 right iliopsoas mask centres. The masks are the
original binary archive layers, not landmarks fitted to a rendered
radiograph. They are used offline only and are not added to the app.
This audit concerns the projected lateral margin of the source's
**iliopsoas** label, not an isolated psoas muscle or a clinical sign.

## Fixed acquisition and paired samples

The exact current pose and projector used a full 350 × 430 mm field,
110 cm SID, 73 kVp, 25 mAs and the grid. For neutral AP, divergent
detector-centre rays were integrated through each native mask at 1 and
2 mm path steps. At rows 170–310 (away from the inferior source face),
find the lateral-most same-side sample with at least 2 mm of label
path. Compare sample centres ±3 and ±5 detector mm around that point,
retaining pairs with ≥5 mm labelled path inside and ≤1 mm outside.
A sensitivity subset excludes pairs with ≥3 mm of high-density
(>250 HU) path or ≥5 mm of enclosed low-density (<−500 HU) path.
These are heuristic overlap screens; neither removes other anatomy
or identifies an isolated tissue interface.

The same pixel pairs are followed through primary attenuation,
expected post-scatter detector signal in log units, and noise-free
rendered grey. Then eight deterministic noise realizations assess
how much the same grey difference fluctuates. Positive numbers
mean brighter/more attenuating on the inside sample.

| Side / sample set (1 mm ray step, ±3 mm pairs) | Rows | Median primary log difference | After detector | Noise-free grey difference, 0–255 | Median absolute noisy-pair error |
| --- | ---: | ---: | ---: | ---: | ---: |
| Left, all | 71 | 0.2995 | 0.2725 | 13 | 3 |
| Right, all | 68 | 0.0190 | 0.0238 | 1 | 3 |
| Left, low overlap | 13 | 0.2431 | 0.2202 | 11 | 3 |
| Right, low overlap | 52 | 0.0258 | 0.0313 | 2 | 3 |

At ±5 mm, median all-row primary differences are 0.4320 left and
0.0200 right, and the noise-free grey differences are 20 and 2.
The qualitative asymmetry holds at both ray resolutions and both
spacings. In the 1 mm/±3 mm all-row witness, 70/71 left primary
differences are positive; 26/68 right primary differences are already
negative **before** scatter and display. The low-overlap subset does
not remove the disparity.

A display-only explanation is not supported: the right-side contrast
is weak and mixed in sign at the primary stage. The measurement does
not isolate the cause to muscle anatomy, segmentation or any one
superimposed tissue, and does not establish normal visibility.
A stronger global window or a painted symmetric outline is not a
justified source correction. Preserve the existing acquisition until
an independent matched reference shows what anatomy or transport needs
to change. No runtime, grading or readiness change.

```sh
python scripts/review-abdomen-psoas-masks.py /path/to/s1397_resampled.zip /tmp/psoas-masks
node --import tsx scripts/review-abdomen-psoas-signal.ts /tmp/psoas-masks
```

The Python check needs NumPy and VTK. Both scripts pin their inputs;
the first checks all original voxels against the existing source and
checks mask samples against the actual live pack. No assets are added
to the repository.
