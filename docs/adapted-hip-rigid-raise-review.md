# Horizontal-beam hip: opposite-leg rigid-bone screen

Offline rejection screen only. No geometry or control is enabled in the app. This is not recommended clinical positioning.

The audit extracts each side's hemipelvis, femur, patella, tibia and fibula separately from the [pinned project source](https://github.com/lucgrn3/anatomy-models/tree/ac52bab01f467660d90e9d846398cba278dae59f) (per-node credit in that source; existing project pack provenance is unchanged). It guards the exact source bones Git blob and both pack SHA-256 values and verifies that the native pelvis/femur coordinates agree with the packed source frame. Commands with the pinned bones GLB in the indicated directory and the prepared hip regional pack:

```sh
node --import tsx scripts/export-adapted-hip-raise-review.ts <pinned-source-dir> /tmp/hip-raise.json
python scripts/review-adapted-hip-rigid-raise.py /tmp/hip-raise.json
```

The Python screen uses NumPy and VTK 9.3.1. For each affected side, the other femur and distal bones are rigidly raised together about the model's sampled hip head. This deliberately omits movement of the knee and redistribution of surrounding tissue. It preserves edge lengths and keeps the originally aligned detector and tube fixed. For each pose, 400 finite rays test a 60 × 60 mm model witness around the projected affected femoral head; this is not a clinical field. VTK checks intersecting triangle pairs between the raised femur and its hemipelvis, and between the moved bones and the affected femur. Pair counts describe this test mesh, not penetration volume or injury.

| Affected setup | Neutral screen hits | All tested raises | Neutral hemipelvis/femur pairs | Raised hemipelvis/femur pairs |
|---|---:|---:|---:|---:|
| Left | 315 / 400 | 0 / 400 each | 45 | 63–79 |
| Right | 315 / 400 | 0 / 400 each | 22 | 63–76 |

The displaced bone silhouette clears every sampled witness ray at each of six nonzero test angles (20, 40, 60, 80, 90, 100 degrees). But the same angles produce more hemipelvis/femur triangle intersections than neutral on both sides. No moved bone intersects the affected femur in these samples. Beam clearance therefore does not qualify this simple pivot. Neutral overlap also prevents treating a raw contact count as a universal collision threshold. The two source sides share many mirrored shapes and are not independent clinical examples. The finite witness does not certify every panel ray, and the poses do not certify continuous movement.

Next prerequisite: a same-scene joint path with a contact and clearance check that accounts for native neutral overlap and distinguishes contact from penetration, then knee articulation, continuous skin/soft tissue, remaining equipment and limb components, and finite rays in the same visible and attenuation frame. Don't turn this rejected pivot into the runtime opposite-leg control. The separate detector-frame work from #107 remains valid within its own offline scope.
