# Registered PA/AP chest: keep rotated anatomy in front of the upright Bucky

The previous offset was based on the source's central contact band, not
the finite detector housing in the 3D room. When the registered body
turned, parts of it could intersect the housing or pass behind the
detector plane. In the neutral views the existing gap is 8 mm.

After the learner poses the patient, intersect the actual triangles with
the finite housing footprint. If needed, move the one shared pose in
detector depth by the minimum distance that leaves a 0.25 mm numerical
clearance. Apply it before creating room anatomy, tube's-eye framing,
teaching targets and the radiograph. No rotation, centring, tube angle,
collimation, exposure settings, surface triangles or tissue labels are
changed. Already-clear poses are returned unchanged. The margin is a
numeric tolerance, not advice on clinical patient-to-detector spacing.

| Projection | Turned example (no centring move) | Housing gap before → after | Primary rays changed |
| --- | --- | ---: | ---: |
| PA erect | −45° yaw | −33.35 → +0.25 mm | 98,582 |
| AP | +30° yaw | −12.07 → +0.25 mm | 74,877 |

The two simulated acquisitions use the same 315 × 365 mm field mask before
and after; counts are rays changing by more than 0.015 log attenuation.
The geometry check sweeps 210 poses, using yaw from −45° to +45° and up to
±100 mm of translation in either detector axis. The 30 PA and 60 AP
corrections only move the depth axis. Worst baseline penetrations were
49.18 mm PA and 43.47 mm AP. The lateral chest, other chest sources and
tabletop examinations are not affected.

The matched browser test takes actual neutral and rotated exposures at
390px touch and 1280px desktop. The three neutral canvases (room,
tube's-eye and exposure) are unchanged. In the turned examples they all
respond to the same spatial correction, and the view keeps its existing
clinical display orientation. The learner still controls the rotation
and opens the normally closed jaws manually.

This fixes a simulator collision, not clinical positioning, posture or
diagnostic fidelity. Other room equipment and whole-body collision
detection are outside the scope. Chest articulation and comparative
image qualification are still open.

Run `node --import tsx scripts/validate-frontal-chest-support.ts` on
prepared assets. With two built versions, run
`CHEST_SUPPORT_BASELINE=/path/to/parent/dist node scripts/validate-frontal-chest-support-browser.mjs`.
