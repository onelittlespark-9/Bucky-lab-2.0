# Wrist PA and lateral: smoother shared contour

The old wrist surface had regular steps and bumps through the central
wrist and along the adjacent forearm. They were visible in the room,
the tube's-eye view and the soft-tissue margin on simulated exposure.
Both projections now use the finer interpolation already tested in the
same native hand frame. Bones and muscle seed the skin; connective
geometry stays in the attenuation model but does not seed its own skin
spurs. The room and acquired image continue to share one posed shell.

## Matched tests

The 95th percentile of outline deviations at 1 mm intervals through a
120 mm band around detector centre improved in each setup:

| Projection and simulator hinge setting | Old | New |
| --- | ---: | ---: |
| PA neutral | 1.89 mm | 0.13 mm |
| PA +20° | 1.57 mm | 0.15 mm |
| PA −20° | 1.89 mm | 0.14 mm |
| Lateral neutral | 1.68 mm | 0.16 mm |
| Lateral +20° | 1.68 mm | 0.17 mm |
| Lateral −20° | 2.05 mm | 0.19 mm |

The skin is one outward, closed component (199,096 triangles).
All 101,826 repeated vertex records of the 29 registered bones remained
inside in each of the six settings, with no change to relative bony
positions. All eight carpals, the targeted ends of the radius/ulna and
the proximal metacarpals remained within the same detector field.
The gate clips the actual shell triangles against the detector's
physical footprint: the lowest point was at least 5.02 mm in front
of the plane in the six updated settings. This is receptor clearance,
not a model of how the whole arm contacts the table. Geometry from
the extended source arm can cross the plane outside the footprint.

The geometry gate runs under `npm run build`. With the app running,
`node scripts/validate-knee-browser.mjs --wrist` repeats room,
tube's-eye and exposure captures at 390 and 1280 px; repeat with
`BROWSER=webkit`. A supplied `SURFACE_BASELINE_DIR` also checks
Hand PA and Forearm AP remain byte-identical in all three views.

The synthetic skin is not scanned anatomy. This does not validate
individual carpal motion, a true clinical lateral positioning sequence,
or comparative image realism. No independent CT patient was added.
