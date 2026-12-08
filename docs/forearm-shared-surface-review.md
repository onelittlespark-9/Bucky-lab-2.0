# Forearm AP and lateral: smoother shared soft-tissue borders

The stepped borders were reproducible in the room, the tube's-eye view,
and the simulated X-ray. The forearm now uses the existing interpolated
limb surface, retaining its own native anatomy, lattice scale and 6 mm
padding request. The raw bones and soft-tissue groups are unchanged.
The positioned exterior used in the room is also the exterior used for
attenuation. No additional anatomy asset or independent CT is loaded.

## Matched tests

The 95th-percentile change in outline slope across a 120 mm central
shaft band at 1 mm intervals decreased in all six tested setups:

| View | Rotation | Old | New |
| --- | ---: | ---: | ---: |
| AP | 0° | 2.03 mm | 0.084 mm |
| AP | +15° | 1.85 mm | 0.078 mm |
| AP | −15° | 2.33 mm | 0.088 mm |
| Lateral | 0° | 2.38 mm | 0.097 mm |
| Lateral | +15° | 1.76 mm | 0.121 mm |
| Lateral | −15° | 1.79 mm | 0.081 mm |

The gate checks one outward manifold (40,092 triangles and 60,138
paired edges); containment of all 117,810 repeated bone vertex
records in each pose; and unchanged relative positions of all
native internal vertices. The greatest change in shared detector
support depth is 1.83 mm. Exact triangle clipping checks at least
7.28 mm skin clearance over the physical detector. The central
shaft silhouette area stays within the bounds in the gate.

Both joint ends, the entire radius and ulna shafts and the teaching
margin still fit the unchanged 30 × 40 cm detector in all six matched
rotations. The expected target changes by less than 1 mm in the
projected bounding-box coordinates and dimensions. The acquired
collimation mask is identical; attenuation follows the changed
exterior. The previous smaller receptor still clips both joint
areas, and the joint target tracks manual shifts and magnification.

`npm run build` runs `scripts/validate-forearm-coverage.ts`.
Use `node scripts/validate-knee-browser.mjs --forearm` with the app
running and then repeat with `BROWSER=webkit`. A paired run with
`SURFACE_BASELINE_DIR` checks that the 390 px and 1280 px room,
tube's-eye and acquired captures change in Forearm AP/lateral, but
remain byte-identical in Hand PA and Wrist PA/lateral.

This is a smoother synthetic envelope, not a validation of clinical
positioning, anatomical superimposition or fine bone detail.
