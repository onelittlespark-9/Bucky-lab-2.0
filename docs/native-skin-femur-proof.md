# Native skin and femur geometry proof (not in the app)

**Result:** the original BodyParts3D skin is a thin connected material sheet.
Actual exterior connectivity does not recover bulk tissue from the uncropped
whole-body source. A bounded femur-level slab does recover continuous outer
form, retains air between the legs, contains both native femora, and can
drive both the optical and acquisition renderers in the same coordinate frame.

This is a rigid research phantom, not a new patient, positioning lesson or
clinical comparison. The proof neither reuses CT nor applies original
skin to the runtime skeleton from a different atlas revision.

## Reproduce

Obtain `FJ2810.obj` (skin), `FJ3259.obj` (left femur) and `FJ3365.obj`
(right femur) from the original
[BodyParts3D 4.0 IS-A Polygon 99% archive](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html),
under `isa_BP3D_4.0_obj_99/`. The offline TypeScript check verifies exact
SHA-256 for all three. BodyParts3D, © The Database Center for Life Science
licensed under [CC Attribution 4.0 International](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html).
This project tests derived lattice surfaces; no source geometry, raw
download, offline image or derived anatomy is bundled.

From the repository after `npm ci`, use a C++20 compiler:

```sh
src=/path/to/extracted/native-meshes
out=$(mktemp -d)
c++ -std=c++20 -O3 -Wall -Wextra -Werror scripts/review-native-skin-flood.cpp -o "$out/skin"
for phase in '2 .131' '2 .527' '1.5 .283'; do
  set -- $phase
  "$out/skin" "$src/FJ2810.obj" "$1" "$2" "$out/full.bin" >"$out/full.json"
  "$out/skin" "$src/FJ2810.obj" "$1" "$2" "$out/slab.bin" 353 849 >"$out/slab.json"
  node --max-old-space-size=4096 --import tsx scripts/review-native-femur.ts \
    "$src" "$out/full" "$out/slab" "$out/pass-$1-$2"
done
```

The C++ proof blocks six-neighbour lattice edges with actual triangle
crossings, then labels exterior-connected nodes by a boundary flood. No
thickening or first-to-last ray filling. Run the same graph with artificial
bounds 353–849 mm on the original superior axis; fill only the components
that the same exterior flood cannot reach. Then apply the existing local surface reconstruction to the resulting mask
and extract an oriented interpolated surface and check all source femur vertices against it
independently by ray parity. The optical and simulated exposures use the
identical resulting posed skin buffer; the bones share its rigid transform.
This is a single-source synthetic attenuation test, not calibrated material
or density. The 390 × 600 mm synthetic review frame is **not** an in-app
detector option.

## Evidence and hold

| Test | Result |
| --- | --- |
| Exterior-disconnected whole-body volume | 3.43019–3.43045 L (only the native thin sheet); zero of 3,197 raw femur vertices inside |
| Bounded volume, same source and graph | 20.331–20.385 L across 2 lattice spacings / 3 phases; all 3,197 femur vertices inside after extraction |
| At source X = 90 mm, Z = 525 mm | ~3–4 mm sheet versus 148.5–150 mm bulk depth; at Y = −85 mm there are still two separate thigh intervals |
| Oriented extracted skin | About 1.4 million triangles at 2 mm; all edges oppositely paired, three connected components. Finer study is even heavier, not a mobile asset |
| Same focal spot, position and field mask | At 110 cm SID the native sheet behaves as a shell; restoring recovered tissue materially increases skin-only line integrals at frontal and side rays; six rigid test angles retain the bulk signal |
| Fixed opaque frontal shaft patch (40,330 adjacent pairs) | p95 adjacent red-channel steps fell from 23 to 6 levels after local mask smoothing at 2 mm, using the same lighting. This is not a whole-body quality claim. |
| Real medial air gap | Remains open in optical raster and transmits the corresponding sampled frontal ray; no visual-only air gap |

For the matched smoothing control, add `--unfiltered` to the TypeScript
command with the same mask and a different output prefix. This keeps the
mask threshold and posed optics, but skips the local mask filter.

The artificial superior and inferior caps are visible. This pilot includes
the native femora but does not have a complete pelvis, knee, arms or
interior soft-tissue model; it cannot replace the runtime femur, pelvis or
whole-body patient. The open path into the full-body interior remains to be
located without sealing valid air spaces. Production needs source-aware
exterior reconstruction with real anatomical openings, decimation measured
against contours and path length, shared joint motion and support, and
separate procurement/validation of the missing tissues.

## Separate finding: the existing femur detector physically cannot fit both ends

Using the unchanged regional runtime source and the app's perspective
transform at 110 cm, the AP femur alone spans approximately 494 mm at neutral
and lateral approximately 501 mm, versus the selected 430 mm detector height.
At ±15° the lateral span reaches approximately 508 mm. Both neutral ends
project outside the receptor. Replacing the skin interpolation alone
cannot correct this; re-centring one oversized projection cannot either.
Before any claim of whole-femur coverage, validate separate overlapping
proximal and distal fields on the actual detector, deliberately preserving
patient/exposure geometry. Keep the revised soft tissue in front of the
receptor in both parts and check the hip and knee targets independently.

## Compact shared exterior (offline)

Run the same TypeScript comparison with `--compact` as the final argument
for each lattice in the reproduction above. It uses the existing
topology-protected mesh simplifier with a 100,000-triangle ceiling,
a 0.35 mm simplifier error budget and **no** additional fairing.
No anatomy asset is embedded or published. Only the real exterior triangles
are reduced; both source femora, acquisition and optical transforms are
unchanged.

The comparison checks opposite-paired edges, component count and Euler
characteristic, both femora with independent parity, signed volume,
four actual optical and X-ray air-gap samples, support, and paired
contours and through-tissue signal at six angles. It saves dense and compact
AP/lateral optical and image outputs in the supplied scratch prefix.
Contour disagreement is exclusive occupancy divided by the combined
optical footprint. Signal disagreement is the sum of absolute differences
over the common optical footprint divided by the dense model's total
signal. These are comparisons to the dense research phantom, not to a
clinical image. The 8 mm support plane and the 390 × 600 mm field are
matched research fixtures, not a positioning protocol.

This does not fix the visible artificial thigh ends, add a pelvis or knees,
qualify flexion, or show that acquisition fits the real simulator's detector.
Even a compact candidate must stay offline until those parts can share
source geometry and transforms and clear measured contact and coverage
checks. Preserve the current live rendering and keep the census unchanged.

| Lattice (mm / phase) | Dense triangles | Compact triangles | Max projected contour disagreement | Max signal disagreement | AP/lateral shaft luminance p95 |
| --- | ---: | ---: | ---: | ---: | --- |
| 2 / .131 | 1,426,144 | 100,000 | 0.052% | 0.076% | 2 → 1 at both angles |
| 2 / .527 | 1,424,688 | 100,000 | 0.055% | 0.075% | 2 → 1 at both angles |
| 1.5 / .283 | 2,538,896 | 100,000 | 0.076% | 0.087% | 3 → 1 at both angles |

All 18 rigid poses retained the dense reference support plane within
0.092 mm; each lattice retained all 3,197 femur vertices, all three
components and Euler characteristic 6. The worst p99 absolute ray change
was 0.042 in simulator attenuation units. The no-flag control produced
byte-identical dense AP/lateral optical and image output files for 2/.131.
