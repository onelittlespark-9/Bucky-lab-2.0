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
