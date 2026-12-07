# Smoother shared surface for OM and OM30

The regional head came from a coarse voxel-boundary skin. It had 119 edges
incident to more than two faces and visible grid ripples. Both occipito-mental
views now use a closed, interpolated 2.5 mm envelope constructed from the
same licensed and registered bone and muscle meshes. The 28 existing
connective groups still take part in acquisition; they no longer seed the
outer shell. Opaque mode draws the synthetic skin alone. The internal
anatomy view remains available.

| Surface measure | Previous | Updated |
| --- | ---: | ---: |
| 95th-percentile front outline step | 1.292 mm | 0.214 mm |
| 95th-percentile side outline step | 2.129 mm | 0.335 mm |
| Faces | 54,124 | 207,800 |
| Edges with more than two faces | 119 | 0 |

All 311,700 edges now pair in opposite directions in a single shell. All
17,637 distinct, layer-tagged skeletal vertex samples are contained.
Including tooth layers, every original bone, muscle and connective triangle
is retained. The projected source geometry does not rotate independently
of the displayed head. Only the changed outer layer and shared receptor
seating influence differences within a matched acquisition.

In fixed 1 mm source-frame samples, the new surface leaves 451 and 430
air samples at the two nasal entrances (previously zero) and 319 and 304
along the outer mouth regions (previously 88 and 107). At least 97% of
previously empty orbital-margin samples stay empty; 12 were lost across
both sides and total local clearance increased. These are local envelope
checks, not segmentation of the full sinuses, nasal airway, oral cavity or
orbital soft tissue.

At 45° and 25° head extension, plus 45° with ±12° of rotation, both OM
and OM30 keep all 1,452 sampled source triangle points from the selected
maxillary and zygomatic meshes on the unchanged 18 × 24 cm receptor with
the field fully open. Pose changes move the remaining skin and actual
simulated exposure together; their detector field masks stay identical.
The changed seating depth is shared, not applied independently to the
3D model and exposure.

The current OM and OM30 browser exposures still have weak midface and
sinus detail. Neither imaging contrast nor head articulation has been
clinically compared to a qualifying radiograph. In particular, do not
treat this surface work as validated orbit-floor or maxillary-sinus
visibility. The simulated views retain their existing functional status.

## Reproduce

`node --import tsx scripts/validate-facial-surface.ts` (also in the build).

With baseline and candidate builds on disk, run
`FACE_BASELINE_DIST=/path/to/baseline-dist node scripts/validate-facial-browser.mjs`.
It compares the two actual positioning views and the exposure, checks that
head pitch changes the acquired image, and checks cervical and shoulder AP
as exact controls at 390 and 1280 px.
