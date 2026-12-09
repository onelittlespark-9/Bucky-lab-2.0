# AP pelvis: shared local review

This is an isolated development experiment, **not** a new app projection or
release. It keeps the approved catalogue source, assessment guard and download
bundle unchanged. No candidate asset is committed, loaded in the catalogue, or
published. The projection has no accept/score flow.

## Reproduce

After `npm ci`, run:

```sh
node --import tsx scripts/pack-open-atlas-torso.ts
node --import tsx scripts/prepare-shared-pelvis-review.ts
node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4177
```

Open `http://127.0.0.1:4177/scripts/pelvis-review/`. In a second terminal,
`node scripts/validate-shared-pelvis-browser.mjs` checks the actual room,
tube’s-eye and acquisition at a 390 px viewport. The experiment starts
with the field closed. Opening the full test field is a reproducible
control, not a collimation or positioning recommendation.

## What matched

The preparation verifies the pinned Open Anatomy 3D/BodyParts3D input hash.
A 4 mm filtered lattice from the measured, filled 2 mm regional source is
converted into one closed mesh. The view and acquisition use that exact
geometry, move every original internal structure with it, and use the same
detector plane. A bounded fairing of at most 1.701 mm moves the actual surface,
not just its light/shading. No new independent CT or patient is loaded.

The accepted review pack has 240,000 skin triangles and 360,000 oriented
two-face skin edges, no open or non-manifold edges and one component.
A smaller arbitrary surface simplification failed the manifold check and
was not used. Across four matched research poses (0°, 18°, and deliberately
off-centre ±35°), the 95th-percentile ray-thickness error was 2.55–2.77 mm
against the independent filled reference. No resolved bony ray lay outside
the body by more than 0.1 mm; no body rays reached behind the detector.
The mean primary attenuation difference from the independent material-path
audit was under 0.004 log units per detector pixel. The browser exposures
are compared byte-for-byte to the corresponding offline projector runs.
The native source and licences are described in
[pelvis source coverage review](pelvis-source-coverage-review.md).

## Still not ready for the catalogue

The simulated image now shows the lower pelvic ring and proximal femurs
without the hard inferior image cutoff. The 3D surface is still a partial
torso with visible contour stepping, fixed legs and artificial ends outside
the nominal field. Bone attenuation and display contrast still don't show
enough sacral or trabecular structure for grading. The support calculation
is rigid, not a validated contact model. Compare the candidate to an
appropriate licensed pelvis reference and verify real skin/positioning and
unaffected abdomen and hip acquisitions before enabling it beyond this
development route.

## Source-contour candidate: flatter sampling ridges, same registered anatomy

The first 4 mm surface showed repeated ridges across the skin, including
in the tube’s-eye view with the same renderer. A second local candidate
intersects the actual atlas triangles at 149 planes and converts the
outside of the closed contours into a continuous distance field before
extracting the skin mesh. Finding the outer contours avoids treating the
thin inner surface of the labelled skin as a hollow body. One seam of
0.0044 mm was joined; the contour algorithm refuses larger open gaps.
A 1.2 mm allowance reconciles the contour with partially occupied 2 mm
reference cells; it is not a clinical thickness measurement.

To generate and compare it (use fresh directories for the two revisions):

```sh
PELVIS_CANDIDATE_DIR=/tmp/pelvis-grid node --import tsx scripts/prepare-shared-pelvis-review.ts
node --import tsx scripts/prepare-shared-pelvis-review.ts --native-contour
node --import tsx scripts/compare-pelvis-preview-surfaces.ts /tmp/pelvis-grid scripts/pelvis-review/data
```

Across 10,260 shared pixels through the central trunk in a matched
tube’s-eye, the 95th-percentile longitudinal depth ripple error fell
from 0.626 to 0.096 mm relative to the same native skin. The positional
depth error fell from 2.309 to 1.426 mm. These are differences between
two simulated surfaces, not clinical accuracy measurements. The visible
ridge improvement was also checked in the actual local room and tube’s-eye.

The same revised 279,998-triangle surface enters attenuation. It retains
one outward-facing manifold component, with the real thigh and separated
body paths still present. Across the four pose trials the 95th-percentile
tissue-path error fell to 1.645–1.917 mm. No resolved bony path escaped the
body or lay behind the detector. Three grazing rays needed their crossing
multiplicity verified by independent triangle intersections rather than
being treated as outside the body. The room renderer, exposure processing
and live anatomy selection are unchanged.

The visible ends are still cropped, parts of the skin remain imperfect,
and bone contrast is still not qualified. This is not the whole articulated
patient and remains local-only.

## Detector comparison: where the pelvic detail went

Use the native-contour candidate and run:

```sh
node --import tsx scripts/compare-pelvis-detector.ts scripts/pelvis-review/data scripts/pelvis-review/data/detector
PELVIS_COMPARE_SCATTER=1 node scripts/validate-shared-pelvis-browser.mjs
```

After **Simulate exposure**, toggle **Baseline scatter** and **Transmitted
scatter**. The latter uses the existing transmitted single-scatter
approximation, not sharpening or a contrast overlay. The pose, field,
settings (73 kVp, 25 mAs, 110 cm, grid and seed), primary line integrals,
primary detector counts and grayscale mapping algorithm are unchanged.
The alternative estimates scattering along an attenuating path as
`τ exp(−τ)`, rather than the legacy deposited fraction `1 − exp(−τ)`.
That legacy estimate can make predicted scatter dominate thick anatomy
and conceal contrast already present in the primary image. The new mode is
also an approximation; neither is calibrated against a real pelvis
detector or physical scatter phantom. This choice is local to the review.
Baseline remains the default and its four image hashes are unchanged.

Independently traced 5×5 detector patches in the centred view quantify
layers already present in the shared source. Difference values below are
mean 8-bit code separation between the chosen structure and its nearby
opening or contour background, with noise disabled **for the analysis**
only. Each display recomputes the same adaptive windowing algorithm from
its own detector signal. Actual simulated comparison images retain noise.

| Source feature | Baseline | Transmitted |
| --- | ---: | ---: |
| Upper sacral opening, right / left | 3.7 / 3.1 | 15.3 / 13.9 |
| Obturator foramen, right / left | 9.8 / 10.0 | 22.6 / 23.3 |
| Proximal femoral silhouette, right / left | 11.5 / 11.3 | 19.6 / 18.8 |

These are fixed patches, not a sensitivity study or diagnostic threshold.
The adjacent dense/low-density patches differ by 22–31 mm of corresponding
source bone path and 0.47–0.77 primary log-attenuation units before detector
processing. Around the sampled centre of the sacrum the simulated scatter
to primary ratio changes from 9.37 to 0.13; both numbers are model outputs,
not measurements. Saved primary and source bone-path images show what exists
before either scatter treatment. Four same-pose comparisons are required
to preserve the original primary arrays and field exactly.

Compare visually with [RadsWiki's acquired AP pelvis](https://commons.wikimedia.org/wiki/File:Normal-pelvis-001.jpg)
(CC BY-SA 3.0, minor inferior pubic ramus enthesophytes). It is the existing
unmodified `public/clinical-reference/pelvis-ap.jpg`, not a registered
target, detector calibration or source for the simulation. The local
alternative makes the obturator openings, upper sacral outline and
femoral contours easier to distinguish. The symphyseal joint is still much
less distinct than in the acquired example, and the simulated proximal
femora lack its fine trabecular and cortical-to-medullary detail. The source
has exterior bone meshes with an estimated cortex contribution, not a
spatial measurement of cortical thickness, cancellous structure or marrow.
Switching scatter cannot supply that information; don't paint it from a
reference or substitute an unrelated CT. Pelvis remains positioning-only
in the standard application and this comparison does not qualify it.

## Pubic symphysis: trace superimposition before adjusting contrast

After preparing the native-contour candidate, run:

```sh
node --import tsx scripts/trace-pelvis-symphysis.ts
PELVIS_TRACE_SYMPHYSIS=1 node scripts/validate-shared-pelvis-browser.mjs
```

In the local preview, take the neutral test exposure and select **Show
measured detector patches**. Amber shows two 3×3 samples in the projected
joint; cyan marks the comparison patches on either side. The toggle does
not alter the radiograph, and is hidden after moving the patient or leaving
the exposure. The optional local receipt must match the candidate hash and
the test geometry. Neither it nor any image is packaged for deployment.

The atlas groups both hip bones and the sacrum/coccyx under one label.
The audit separates its three connected triangle shells without altering any
coordinates and traces independent rays through each shell. Summed paths at
the 54 sampled detector rays agree with the second, layer-based audit within
0.01 mm. At both joint patches the ray paths through the two hip bone shells
sum to zero. The upper patch nevertheless crosses **9.74 mm** of posterior
sacrum/coccyx on average; the lower patch crosses **0 mm**. The upper joint
is not fused in this mesh: posterior bone can cover its projection.

| Joint patch | Primary log attenuation separation | Baseline separation (8-bit) | Transmitted separation (8-bit) |
| --- | ---: | ---: | ---: |
| Upper, with posterior overlap | 0.214 | 2.1 | 6.2 |
| Lower, no sampled posterior overlap | 0.537 | 9.0 | 16.4 |

Separation is the mean of the two side patches minus the joint's mean.
The two display columns use expected signals to remove noise from the
measurement, not from the actual exposure. The upper contrast deficit is
already present before detector processing. In the [acquired AP reference
from RadsWiki](https://commons.wikimedia.org/wiki/File:Normal-pelvis-001.jpg)
the joint is more distinct; it is another person and not a registered target.
Neither these display values nor the atlas shell separation is a clinical
joint-width or image acceptance threshold. Do not erase the posterior
bone, paint a dark line, or change the routine AP angle to match the
reference. Source material detail and comparative acceptance remain open.
