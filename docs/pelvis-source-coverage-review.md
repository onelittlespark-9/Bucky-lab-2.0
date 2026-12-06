# AP pelvis source coverage review

The current s1397 AP pelvis simulation truncates real anatomy. Source slice
0 is both the first captured slice and the inferior boundary of the regional
pack. Both hip-bone labels and both femur labels intersect that plane. At
neutral and 18° rigid rotation, the radiograph has a straight transverse
cut into the lower pelvic region with the receptor still visibly open below
the cut. Widening the field or resampling the same input cannot restore the
missing anatomy. The draft preserves exploratory exposure but labels the
projection positioning-only and withholds assessment and practice credit.

## Matched comparisons

After preparing assets, run:

```sh
node --import tsx scripts/review-pelvis-sources.ts /tmp/pelvis-source-review
```

It records hashes and produces six actual reconstructions with the
430 × 350 mm receptor, 73 kVp/25 mAs, 110 cm SID, grid, and a repeatable
noise seed. The fully open field is an experimental control, not a
clinical collimation recommendation.

- **Native DVC/Z-Anatomy atlas, already bundled:** both hip bones, sacrum,
  lumbar bones and both femora extend past the missing plane, but the
  grid-derived skin and incomplete/mismatched tissue context give
  block-shaped attenuation transitions and obscure the lower pelvic ring.
- **Pinned Open Anatomy 3D male atlas, already bundled as the underlying
  abdomen atlas:** same-scene body skin, lumbar spine, pelvis, femora and
  selected soft tissues. Both obturator foramina, the pubic symphysis
  region, and proximal femoral shafts are visible without the horizontal
  source cutoff. However, tissue paths show bright surface/edge artefacts
  and excessive contrast between the skeleton and the surrounding soft
  tissue. Visible complete geometry is not enough to select this candidate
  for a teaching-quality acquisition.

Neither candidate replaces the current projection in this step. The
Open Anatomy 3D male atlas is the stronger starting geometry. Validate
ordered skin entry/exit paths, bone containment, ray-path registration,
and representative tissue contrast using the same posed model before
considering activation. Use pinned source credit and licence from
`public/anatomy/open-atlas/`; this experiment imports no new patient data and
is not a comparison against clinical images. Do not use these unqualified
images to teach pelvic rotation or clinical acceptance.
