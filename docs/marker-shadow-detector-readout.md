# Keep receptor marker shadows out of tissue signal estimates

An exposed physical marker blocks primary and scattered radiation at
its receptor pixels. Those low counts are real in the simulation,
but they are not evidence that an exposure starved the anatomy of
photons. Previously the tissue-signal readout and independent review
still treated a tissue ray that ended beneath a marker as a valid
sample of tissue signal.

The acquisition includes the sampled in-field marker mask in its
result. The console's recorded mean and independent review's mean
primary, scatter fraction and low-primary fractions omit those
samples. Air and unexposed samples are still excluded. Geometry
and anatomy counts still include tissue rays beneath the marker,
and the marker is still physically recorded in the image. If the
marker leaves no valid tissue signal, the readout says so instead
of showing a zero mean. There is no change to dose, detector counts,
acquisition, display pixels, marker placement or scoring.

Fixed numeric AP elbow example: 24 × 24 mm field centred on an
overlap, 70 kVp, 5 mAs, 110 cm SID, no grid, no detector noise.
This is a regression fixture, not a positioning prescription.

| Measure | Previous | Excluding marker shadow |
| --- | ---: | ---: |
| Tissue signal samples | 576 | 504 |
| Recorded mean (simulator counts) | 3,076.1 | 3,512.0 |
| Low-primary tissue samples (fraction) | 10.1% | 0.0% |

All 72 excluded samples were exposed marker pixels over tissue.
A marker entirely outside the field never creates an exclusion.
Raw signals and clinical exposure indices are not calibrated.

```sh
node --import tsx scripts/validate-marker-tissue-readout.ts
MARKER_BASELINE_URL=http://127.0.0.1:4180 MARKER_CANDIDATE_URL=http://127.0.0.1:4181 \
  node scripts/validate-marker-tissue-readout-browser.mjs
```

The paired browser fixture runs independent manual acquisitions at
390 and 1280 px. It verifies the false low-signal result on the
baseline, correct post-submission readouts, and byte-identical marked
and unmarked radiographs at matched settings.
