# AP hip: detector transfer and the native femoral outline

Both AP hip starts from the preceding draft are unchanged. This patch
uses the existing transmitted single-scatter approximation for the atlas
AP hip, rather than the broad legacy scatter pedestal. It does not change
any projected bone, primary ray, collimation, kVp, mAs, displayed image
profile, or adapted horizontal-beam geometry. This is educational detector
physics, not calibrated scatter, dose or clinical image quality.

## Measured effect at a fixed pose

Use the pinned bilateral atlas, 240 × 300 mm detector, centred 208 × 250 mm
field, 73 kVp, 25 mAs, 110 cm SID and grid. For a reproducible signal check,
turn off simulated quantum noise; the browser still includes it. Inside the
head/neck neighbourhood take detector ray pairs across the isolated native
femoral outline, excluding pairs where the pelvic bone path changes.

| Source side | Edge pairs | Median primary separation | Expected separation, old → new | Display levels, old → new |
| --- | ---: | ---: | ---: | ---: |
| Left | 87 | 0.568 | 0.241 → 0.537 | 15 → 20 |
| Right | 62 | 0.571 | 0.233 → 0.538 | 15 → 20 |

Median model scatter in the selected dense neighbourhood falls from
roughly 2,370 to 78–86 arbitrary counts. The field mask, primary signal and
line integrals are exactly the same in both transfers. The visible edge is
less washed out; clinical cortical and trabecular detail is still missing.
The smaller pedestal also stops artificially suppressing quantum-noise
contrast. It does not increase the number of primary photons.

## Why not ship a rotation control?

The same validator also isolates a geometric effect. It fits an atlas
femoral head and estimates the direction of the shaft from native sections.
At ±10° and ±20° about that line, the femur-only trial leaves the pelvis,
opposite side, soft tissue, field and detector transfer unchanged. Across
both sides, 301–989 isolated outline samples and 3,024–4,886 raw line
integrals change. This establishes a separate pose effect, not a
soft-tissue-safe motion path or a correct trochanter profile. No trial pose
is selectable. Validate source attachments, continuous contact and matched
reference silhouettes before enabling independent motion. See [original
clinical study on hip rotation and projected offset](https://pubmed.ncbi.nlm.nih.gov/24954484/) for the distinction.

Reproduce with `node --import tsx scripts/validate-ap-hip-detector.ts`
after unpacking the pinned assets.

Actual paired Chromium and WebKit exposures at 390 and 1280 px also passed,
with the default noisy detector, separately for each side. The room canvas
and all out-of-field pixels were unchanged. The mean level in the sampled
femoral region fell by about 22 grey levels in both sides, consistent with
the reduction in washout. The same detector signal change is not a newly
fitted view or proof of clinical joint-space diagnosis.
