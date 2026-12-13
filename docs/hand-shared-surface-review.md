# Hand PA and oblique: smoother registered surface

The old blocky outline and apparent fusion between some fingers were
reproduced in the room, tube's-eye and actual simulated exposures.
The old surface used 3+ mm grid-cell faces, rounding shared corners
without removing the steps. Per-layer filling could also span the gaps
between structures in grouped wrist and digit capsules.

Hand PA and oblique now interpolate one closed envelope on a finer
lattice (1.5 mm minimum step, at most 240 steps along the longest source
axis before padding), with one step of soft-tissue padding and local bone
support. Connective geometry no longer seeds the envelope, but its
native vertices, layers and attenuation are unchanged. Showing internal
anatomy still reveals the native structures. The opaque room and
tube's-eye show the same skin transformed for acquisition, without
isolated connective tips showing through synthetic skin.

## Numeric and visual evidence

From each labelled phalanx pair's native transverse sections, the gate
searches for contiguous columns that clear every native source triangle
and extend through the entire envelope from dorsal to palmar exterior.
It does not infer separation from an oblique projection. The counts
below use at least three adjacent 0.35 mm samples (about 1.05 mm), with
slices 0.75 mm apart. The same counts held after 20° of PA wrist flexion
when examined in the digit frame. Native geometry is a constraint, not known skin.

| Paired digits | Native-clear rows | Before | After | After narrowest / widest sampled window |
| --- | ---: | ---: | ---: | ---: |
| Thumb / index | 27 | 7 | 27 | 2.45 / 11.90 mm |
| Index / middle | 100 | 9 | 26 | 12.25 / 21.35 mm |
| Middle / ring | 95 | 7 | 19 | 7.00 / 15.75 mm |
| Ring / little | 80 | 10 | 32 | 2.45 / 16.80 mm |

The gate verifies a single closed, outward component (219,616
triangles, 329,424 edges, opposite winding at each edge). Across
neutral and 20° wrist-flexed PA and oblique exams, it checks all
101,826 repeated vertex records of the 29 native bone layers per
setup. Styles and viewing modes cannot replace those acquisition
positions. The simulated soft-tissue projection changes with the new
mesh, while the detector field mask and relative bone positions are
unchanged at matched settings. The default poses and the mildly flexed
poses keep all phalanges in the detector field; the flexed oblique
uses 5 mm manual horizontal recentering. Tested skin vertices over the receptor footprint remain at least
4.3 mm in front of its plane in that surface test. Equipment
contact beyond the receptor is handled separately below.

Run the build geometry gate with `node --import tsx
scripts/validate-hand-envelope.ts`. With the app running, take room,
tube's-eye and acquired image captures with `node
scripts/validate-knee-browser.mjs --hand` and repeat with
`BROWSER=webkit`. The optional `SURFACE_BASELINE_DIR` asserts that
Wrist PA/lateral and Forearm AP captures stay byte-identical, while the
Hand PA/oblique captures change in all three views. Capture sizes are
390 px and 1280 px. This is still an estimated skin shell, not a scan
or independent reference. Visible residual webbing, individually
articulated digits, wrist kinematics and clinical image comparison
remain open. No CT or independent hand is introduced.

### Finite tabletop contact in PA and oblique

The region's original depth offset used a central strip of the hand.
In the default 45° oblique, no bone or skin struck the raised
detector housing, but part of the shared model outside that strip
penetrated the tabletop by 9.56 mm. The room now resolves contact
against both finite surfaces before computing either preview or the
radiograph. It only lifts the hand when necessary. The neutral PA
is unchanged; the default oblique is lifted about 9.81 mm and
retains at least 5 mm of projected detector clearance for all
phalanges. Detector dimensions and field coordinates do not move.

`validate-distal-arm-table.ts` checks clearance over the supported control
range, including off-centre and partly supported positions. A deliberately
malpositioned hand may still have clipped fingertips at extreme rotation or
flexion; the support correction does not silently recenter an exam.
The underlying hand/wrist shape and its articulation limitations are unchanged.
