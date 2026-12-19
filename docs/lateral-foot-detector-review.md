# Lateral foot: detector structure transfer

The released atlas lateral foot uses a broad scatter estimate based on
interaction probability alone. In the dense overlapping parts of the
image it reduces differences that are still present in the primary
transmitted signal. Switch only this view to the existing educational
single-scatter approximation, which attenuates the scattered contribution
on the remaining path. No geometry, anatomy asset, positioning, collimation,
exposure settings, receptor, or image-processing profile changes.

For the same table-supported neutral pose (240 × 300 detector samples,
centred 220 × 260 field, 57 kVp, 2 mAs, 110 cm SID, no grid), the primary
image selected 2,056 horizontal sample pairs with both log attenuations
at least 3 and an absolute difference between 0.1 and 1. The median
ratio of before-display expected log contrast to primary log contrast
changed from 0.278 to 0.718; the median absolute separation after
display changed from 3 to 6 grayscale codes in the noise-free control.
Primary fluence, geometry and field mask are identical. Tightening the
jaws still removes out-of-field signal without changing shared primary
samples. Lower mAs still increases simulated photon grain.

This is a source-specific engineering result, not a measurement of a
particular anatomical joint space or a claim of clinical realism. DP
and oblique keep their existing transfer. Clinical comparative review,
native bone overlap and broader anatomical fidelity remain open.

## Reproduce

Use the regional foot pack prepared by the repository or the exact
build 370 artifacts. SHA-256 for foot.bin:
`ebf30e4a04237c2b153b1885cdb5b5d1814f436b4d412390c5fb9124f7417c71`.
For foot.json:
`3d82a917c6d478fccf7d2f6b2f795359c68e387d12f59ba478d1e6db43417a47`.

```sh
node --import tsx scripts/validate-lateral-foot-detector.ts
FOOT_BASELINE_URL=http://127.0.0.1:4180 FOOT_CANDIDATE_URL=http://127.0.0.1:4181 \
  node scripts/validate-lateral-foot-detector-browser.mjs
```

The browser check takes paired 390/1280 px Radiography captures. It
requires a changed lateral frame and byte-identical DP and oblique
controls, with the same dark area outside collimation in each case.
