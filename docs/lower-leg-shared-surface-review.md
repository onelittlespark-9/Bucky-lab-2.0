# AP and lateral tibia/fibula: smoother shared outline and detector fit

The previous long-leg skin had repeated steps in the room, the tube’s-eye
view and the soft-tissue outline in both simulated acquisitions. The cause
was the same coarse grid-face extraction identified in the knee, not
canvas resolution or exposure contrast. This batch uses a closed,
interpolated skin surface derived from the same registered source bones
and soft-tissue meshes. It leaves the knee, ankle and foot projection
pipelines unchanged. The long-leg surface does not use the ankle's
calf-gap closing step. No extra bones, independent patient, CT, or
clinical images are used to produce the simulated acquisition.

The old support estimate inspected only the centre of the leg and
missed the outward contour at the ends. In the default lateral example
the full skin extended 9.68 mm below the detector plane. The shared
rigid pose now keeps the full limb at least 0.25 mm in front of the
detector. That clearance alone made a few distal bone sample vertices
project off the original field. The two long-leg presets therefore start
the **patient** 6 mm higher, without changing the 35 × 43 cm receptor,
field, SID, tube angle or the user's ability to centre and collimate
independently. This is a default for this atlas, not a clinical
positioning rule or a model of skin compression against the receptor.

## Evidence

| Actual projected skin outline in the same transverse/axial frame | Before | After |
| --- | ---: | ---: |
| AP 95th-percentile contour ripple | 1.020 mm | 0.087 mm |
| Lateral 95th-percentile contour ripple | 1.538 mm | 0.104 mm |

Ripple is the 95th percentile of the absolute second difference of both
orthographic contour edges, sampled at 1 mm longitudinal intervals over
the central 360 mm and compared after subtracting the new initial patient
translation. It measures grid stepping, not deviation from real skin.
In the default positions the outline area is within 2% of the old
geometry; the two offset/rotated trials stay within 4%.

The 49,148-triangle skin has 73,722 two-face, consistently oriented edges
and one closed outward component. All 187,440 evaluated bone vertex
instances remained within the envelope in every trial. The projected
tibia/fibula landmarks retained at least 2.6 mm of margin on all sides
in standard AP, lateral and the two specified ±15° stress positions,
using the full detector for this coverage check. The room and
attenuation both receive the supported pose. The ankle and knee controls
are unchanged in matched room, tube’s-eye and rendered X-ray canvases.

This is a functional draft, not projection or articulation qualification.
The surfacing remains synthetic and has visible residual texture and
source endpoints. No internal cortical/trabecular structure or new knee
or ankle motion is inferred. Learner-selected collimation and centring
can still clip the anatomy, as expected.

## Reproduce

```sh
npm ci
node scripts/import-anatomy-models.mjs
node --import tsx scripts/pack-regional-meshes.ts
node --import tsx scripts/validate-lower-leg-envelope.ts
```

The geometry gate runs in `npm run build`. To check AP and lateral
views at 390 and 1280 px, run
`node scripts/validate-knee-browser.mjs --lower-leg`
against the original draft and the candidate, using separate
`BUCKY_BASE_URL` and `SURFACE_EVIDENCE_DIR` values. On the candidate
run set `SURFACE_BASELINE_DIR` to the original evidence directory.
The test changes no acquisition parameters except opening the field
for the controlled comparisons. Repeat each pair using the same engine.
