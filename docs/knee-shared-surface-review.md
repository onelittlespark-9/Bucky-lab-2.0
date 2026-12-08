# AP and lateral knee: shared synthetic soft-tissue envelope

The previous knee surface was cut from boundary faces of a filled
occupancy grid, with a small corner rounding. The resulting planes were
visible in the room and tube’s-eye, and formed stair-step bands in the
relative attenuation near the knee outline. Higher screen sampling did
not change those planes.

The knee now interpolates that same registered atlas occupancy using the
closed, outward-wound regional surface extractor. Nearby bone samples
support the surface where interpolating the mask would erode it.
The knee does not use the calf-gap closing step from the ankle. The
positioned room, tube’s-eye and simulated exposure share the same posed
outer vertices. The existing DVC/Z-Anatomy/BodyParts3D source, bone and
soft-tissue layers, joint and detector controls are not replaced.
No CT volumes, acquired images, or additional anatomy assets are added.

## Matched checks

Quantify the 95th percentile of the absolute second difference of the
left and right silhouette edges at 1 mm row spacing over the central
140 mm. This is a measure of grid ripple, not error against real skin.
The p95 falls from 0.115 to 0.083 mm in AP and 1.75 to 0.19 mm at the
25° lateral preset. At 0°, 15° and 30° lateral it falls from
1.45–1.77 mm to 0.15–0.19 mm. The central projected area changes
by at most 2.3% in these presets. At the checked 25° lateral the
posterior indentation remains visible and is not filled flat.
A two-body mesh control retains a real air gap.

The native neutral skin has 47,216 triangles, 70,824 outward-consistent
two-face edges and one closed component. Every sampled near-joint
point on the source bones was inside the new skin in AP and at
0°, 15°, 25°, 30°, 55° and 90° lateral; six of 6,393 sample points
were still outside at the deliberately exaggerated 110° position
(previously eight). The original bones follow the identical transforms,
up to the common support shift of less than 2 mm. This is **not** a
bone-contact, physiologic range of motion or clinical hinge validation.
The independent [adapted hip articulation review](adapted-hip-joint-source-review.md)
found overlap with another fixed-hinge fit and remains unresolved.

Actual 390 and 1280 px browser comparisons show the previous outline
bands reduced in AP and 25° lateral, including in their radiographs.
A second lateral exposure at 0° differs from the 25° exposure.
Matched ankle and tibia/fibula lateral room, tube’s-eye and radiograph
images are unchanged. The full detector was opened for a repeatable
test, not as a clinical positioning recommendation.

## Reproduce

```sh
npm ci
node scripts/import-anatomy-models.mjs
node --import tsx scripts/pack-regional-meshes.ts
node --import tsx scripts/validate-knee-envelope.ts
```

The geometry check runs in `npm run build`. For a direct browser
comparison, serve the unchanged parent and the draft with their same
pinned anatomy assets. Run `node scripts/validate-knee-browser.mjs`
first with `BUCKY_BASE_URL` and `KNEE_EVIDENCE_DIR` set to the baseline.
Then set those to the candidate and set `KNEE_BASELINE_DIR` to the
previous evidence directory. Repeat using the same browser engine.

The visible source still has irregular ends and synthetic soft-tissue
texture. This does not supply a complete leg or fine internal bone
architecture. Neither projection is signed off for comparative
radiograph realism, and the adapted hip still cannot expose.
