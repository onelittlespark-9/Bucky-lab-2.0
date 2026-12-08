# Supported lateral spine: restore detector contrast

In the corrected side-lying lumbar and thoracic poses, the previous
broad scatter model added nearly the same signal through both heavily
and moderately attenuating paths. It compressed existing signal and
washed out the vertebrae. Use the existing transmitted single-scatter
approximation only when the exact lumbar or thoracic lateral projection
loads its registered density source. Upright cervical lateral, AP spine
and alternate source types keep their existing routing.

This changes the educational detector response, not the source anatomy,
pose, tabletop clearance, ray geometry, primary attenuation, collimation,
spectrum, image-processing curve or technique. In a matched 240 × 360 mm
preset field the central tissue 10th–90th-percentile spread was:

| Registered lateral | Unchanged primary | Old → new detector | Old → new 8-bit display |
| --- | ---: | ---: | ---: |
| Lumbar | 5.264 | 0.441 → 5.158 | 42 → 125 |
| Thoracic | 3.252 | 0.389 → 3.098 | 27 → 66 |

The gate also checks signal variation in small detector windows anchored
to the source bounds of L2–L4 and T5–T7. These are not segmented
vertebral bodies on the X-ray and do not prove all disc spaces are
visible. Relative noise still increases as mAs drops; changing kVp
still changes primary penetration. Rays common to two collimated
fields are exact and no scatter appears outside the opened field.

Phone and desktop comparisons use the application's actual room,
tube-eye and preset/manual exposure paths. Both positioning views
are byte-exact. Lumbar AP, thoracic AP and upright cervical lateral
are unchanged. This is not clinical image qualification or a new
dose calibration.

## Arm posture remains a separate gate

The current s1397 candidate still rotates as a single rigid volume
and does not have independently registered distal upper limbs.
The last archived superior slice has two lateral components of the
largest connected body mask (threshold > −350 HU, 6-neighbour 3D;
4-neighbour slice counts): 502 and 548 pixels, including 64 and 72
pixels above 250 HU. Both flank the independently labelled skull
extent and reach the grid edge in the superior direction. This is
evidence of truncation, not a radial/ulnar segmentation: a skin-only
repose cannot restore what is beyond the acquired slice.
The regional CAP/upper-arm crops are subsets of that same source.
The alternate archived density source does not add a qualified
motion chain. Held lateral-chest and NIH elbow research in draft
#32 does not demonstrate a coupled shoulder/forearm motion for these
spine views. No visible arm patch, new pose or assessment promotion
was introduced with this detector change.

Run `node --import tsx scripts/validate-lateral-spine-detector.ts`.
Build parent and candidate with the same assets:
`LATERAL_DETECTOR_BASELINE=/path/to/parent/dist node scripts/compare-lateral-spine-detector-browser.mjs`.
