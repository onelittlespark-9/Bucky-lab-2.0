# Offline native hip and knee geometry screening

The horizontal-beam hip exercise remains **positioning only**. This study
tests where candidate joints can be placed on the source already in use.
It is not a patient model, a recommended clinical setup, or evidence that
the legs can be repositioned without contact errors.

## Reproduce

```sh
npm ci
node scripts/import-anatomy-models.mjs
node scripts/review-adapted-hip-joints.mjs
```

The script checks the pinned GLB and index hashes and works in native
atlas coordinates (millimetres; +Y superior, +Z anterior). It reads the
original laterality nodes, not the reduced Hip pack, and does not generate
or modify any application input. It fits the head from a superior-medial
patch of each femur, tests nearby crop boundaries, and withholds four
separate anterior–posterior bands. A tibial plateau axis is estimated from
medial and lateral caps without training on the left source landmarks.

## Results

- **Hip:** fitted centres at X ±84.03, Y 859.99, Z −5.07 mm, radius
  23.76 mm. Crop changes move the centres by at most 0.56 mm; withheld
  bands move them by up to 0.91 mm and show up to 3.27 mm 95th-percentile
  radial error. These are estimates, not clinical joint landmarks.
- **Knee:** source-surface centres at X ±76.09, Y 417.60, Z −33.90 mm.
  Compared with the two source-labelled tibial landmarks on the left,
  the midpoint differs by 3.35 mm and the axis by 2.56°. Crop sensitivity
  on each side is 2.16 mm and 1.12°. There is no corresponding right label.
- **Bilateral is not independent:** over 99% of the two-way femur, tibia
  and fibula nearest-vertex comparisons were within 0.05 mm after
  reflection across the atlas midline. Pelvic bones were different
  (median reflected nearest vertex 1.58 mm). The app imports the source's
  existing right nodes, but matching results across these nearly symmetric
  leg meshes do not constitute independent-sample validation.
- **Bony hip screen:** none of 924 proximal femoral vertices per side was
  more than 2 mm inside the corresponding closed hemipelvis by unanimous
  three-ray parity at the seven tested angles (0° through 90°); one right
  vertex at 75° had ambiguous parity. This does not exclude local shallow
  overlap or show that cartilage is seated. The hemipelvis has only 168
  vertices per side.
- **Bony knee screen rejects a fixed hinge:** neutral and the sampled angles up to 50°
  were clear at this threshold. The first detected overlap was at the 55°
  sample (2 points per side, deepest ≈2.55 mm). At 60°, 7 of 1,026 sampled tibial vertices
  on either side were more than 2 mm inside the femur (deepest ≈4.41 mm).
  At 90°, 43 per side were interior (deepest ≈12.25 mm). These are
  one-directional, coarse surface samples, but the failure is too large
  to promote the pose. Using the source-labelled left axis instead did
  not resolve it: 109 interior samples, deepest ≈13.27 mm at 90°. A clean sample would not establish adequate contact.

The next fit must include rotation **and** translation through flexion and
patellar movement, followed by independent anatomical contact validation.
A second mesh set can provide an offline comparison but is not a substitute
for changing the pose of the actual geometry used for exposure. The
[University of Denver collection](https://digitalcommons.du.edu/visiblehuman/)
has CC BY 4.0 specimen-matched lower limbs with cartilage and outer skin
for that purpose. The [published high-flexion model](https://doi.org/10.1007/s10439-017-1920-7)
is a reference for knee coupling, not a transform to paste into this atlas.
The held model still needs soft-tissue enclosure and support, opposite-leg
and beam clearance, and matched detector exposures before image assessment.
