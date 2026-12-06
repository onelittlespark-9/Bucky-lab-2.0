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
