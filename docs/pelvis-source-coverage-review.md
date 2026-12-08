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

## Measured skin path and reconstructed interior

Run the optional pixel-level audit with:

```sh
node --import tsx scripts/review-pelvis-sources.ts /tmp/pelvis-source-review --audit-paths
```

The labelled Open Anatomy mesh is a **thin skin tissue**, not a solid patient
outline. In the 0° and 18° configurations respectively, its oriented crossings
close on every intercepted ray, and the net signed path agrees with the
explicit sum of skin intervals within 0.02 mm. Alternative arithmetic on the
same crossings is therefore not a fix. At 0°, for example, pixel (247,188)
passes through 1.75 and 2.22 mm of anterior/posterior skin with about 221 mm
between them. An independent ray/triangle intersection reproduces these
crossings to 0.001 mm. The old volume interpretation omitted the intervening
soft tissues. Using the first-to-last skin hit everywhere would also bridge
real air between different parts of the body.

The offline replacement derives a solid from the **same original skin**
intersected at successive 2 mm anatomical planes. Within each plane it
fills the interior reachable only across a measured skin contour, preserving
genuine exterior-connected gaps. It interpolates those samples in 3D and
sums disjoint detector-ray intervals. Bone and organ paths are calculated
from the same posed anatomy, then constrained to this interior for primary
attenuation. The new path explicitly omits samples behind the receptor.
No synthetic bones, artificial inferior slices, clinical image, or second
patient is introduced. The existing runtime source has not changed.

In the two nominal centred cases, using thin skin as the body boundary
left more than 99% of bone-intersecting rays outside the assumed body for
at least 0.1 mm. The reconstructed interior contains every resolved bony
path at that threshold (66,180 and 66,074 rays checked). The genuine air
gap between both thighs is retained, as are separated body paths seen by
4,799 and 5,938 rays. Actual reconstructions retain the lower ring and
proximal femora with a continuous body profile rather than a skeletal
outline. Contrast remains insufficient for teaching sacral detail and
trabeculae. Five and ten material rays respectively still have unmatched
crossings, so the derived image is not anatomy acceptance evidence.

The audit also checks deliberately off-centre, rotated placements. These
are mathematical stress cases, not recommended positioning angles.
With the existing local contact calculation, the derived skin projects below
the receptor in 10,625 and 5,967 rays, by up to 31.25 and 29.68 mm in the two
stress settings. A separate run moves every source layer together by 39.07
and 39.38 mm respectively, enforcing an 8 mm minimum separation from the
detector plane on the full source exterior. The derived interior then has
zero below-detector or out-of-envelope bone rays in both cases, with the
detector, tube and field unmoved. This is a measured rigid support correction,
not a validated patient support/contact model; it's not a setup instruction.

**Next gate:** derive a closed exterior in the same atlas coordinates and
pass measured source-to-surface and ray-to-detector equivalence, then compare
representative anatomy and image contrast at actual AP acquisition settings.
Check shared pose, whole-body support and unaffected Abdomen AP and Hip AP
before opting in to this source. Until then, preserve the positioning-only
limit and existing production release.
