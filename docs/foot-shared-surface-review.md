# Foot DP, oblique and lateral: smoother shared foot surface

The old outer surface was made from rounded grid faces. Their edges
appeared as ridges in the 3D room and tube’s-eye and as stepped tissue
margins in the radiograph. The new surface is interpolated at 3 mm
spacing with local support from the same registered source bones. The
room, tube’s-eye and attenuation still use one positioned mesh. The
source skeleton, heel and toe geometry, projection angles and detector
size are unchanged.

The pack uses X, Z, Y from the native anatomical frame, so the long
calf points in **+Z**, not +Y as in the ankle pack. Its metadata
records the superior reference from the same malleolar landmarks,
63.61 mm in the foot pack. The calf-only support step blends in above
85 mm from that point and uses a cross-sectional radius no greater than
12 mm. It closes narrow internal gaps between some source muscle
groups. It does not run on the heel, forefoot or toes, or erase the
larger remaining fork high in the displayed calf. There is no scanned
skin here, so do not infer the real body surface from the filled gap.

## Measured checks

| 95th-percentile outline ripple | Previous | Revised |
| --- | ---: | ---: |
| DP | 1.98 mm | 0.35 mm |
| Oblique | 1.75 mm | 0.30 mm |
| Lateral | 2.84 mm | 0.38 mm |
| DP rotated 15° | 2.66 mm | 0.61 mm |

The measure is the absolute second difference of the silhouette edges,
at 1 mm row spacing over the central 190 mm. It describes stepped
geometry, not an error against real anatomy. The central outline area
changes by 5.3–6.6% across these trials. The 158,320-triangle surface
is one outward-wound closed component with 237,480 consistently
paired edges. All 159,342 evaluated bone vertex instances stayed
inside the envelope at each of four positions. The heel and toes stay
within the same detector; there are no skin or target bones behind it
in the checked positions.

Against the same fine mesh without the calf-only step, 3,694 fixed
spatial samples changed from air to tissue and none were removed.
Every sampled path below the checked proximal boundary was identical
and 73 sampled air points between the distal toe outlines remained open.
Those points are not a count of toes or proof of a clinically correct
skin contour. The underlying bone poses match the baseline up to the
shared span-to-detector adjustment of less than 5 mm.

Matched mobile and desktop room, tube’s-eye and acquisition canvases
show smoother margins in the three foot views. Ankle and tibia/fibula
control canvases were byte-identical. Surface shading/texture,
the source ends, proximal calf fork, bony overlap and fine internal
attenuation remain unqualified. User collimation and articulation
behaviour are unchanged.

## Reproduce

```sh
npm ci
node scripts/import-anatomy-models.mjs
node --import tsx scripts/pack-regional-meshes.ts
node --import tsx scripts/validate-foot-envelope.ts
```

The gate runs in `npm run build`. For matched 390 px and 1280 px
browser captures, run `node scripts/validate-knee-browser.mjs --foot`
against each version with separate `BUCKY_BASE_URL` and
`SURFACE_EVIDENCE_DIR` settings. On the candidate set
`SURFACE_BASELINE_DIR` to the prior evidence directory. The tests
open the full field for reproducibility, not as a clinical recommendation.
