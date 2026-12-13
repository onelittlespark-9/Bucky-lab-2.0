# PA chest: linked shoulder-roll feasibility screen

**Offline result: do not promote this motion.** [The PA review overlay](pa-chest-scapular-review.md)
measures the fixed source problem. An image can appear to fix it while
the scapula no longer follows the thoracic wall.

The screen uses the same hash-verified DVC/BodyParts3D chest used in the
PA room and scan-free mesh exposure. It keeps the lungs, ribs, focal
spot, detector and field fixed. Each clavicle rotates about a native
medial anchor, carries the acromial attachment, and the humerus follows
the entire scapular transform. Right-side anchor estimates start from
mirrored labelled landmarks and snap to the actual right-hand meshes.
The code never translates a scapula away from the linked arm or deletes
bone from the acquired field. The axes and exploratory angle grid are
model assumptions, not clinical positioning or motion ranges.

| Screen, same setting on both sides | Outcome |
| --- | ---: |
| Non-neutral linked settings | 84 |
| No increase in sampled bone-pair triangle contacts | 60 |
| Of those, zero shoulder-blade/lung overlap on the fixed receptor | 17 |
| Of those 17, retained original skin envelope and rib proximity | 0 |
| Partial endpoints passing the 5 mm model/old-envelope proxy | 2 |
| These endpoints also passing all three intermediate samples | 0 |

At neutral the fixed lung counts are 28,718 and 30,800, of which 7,260
and 7,108 overlap. Zero overlap did not imply fit: the best rib-distance
clear case increased the median distance of the tracked scapular patch
to rib vertices by about 16 mm bilaterally and put 573 left and 568
right girdle samples beyond the old exterior. The clear case with only
three exterior misses per side increased the median by about 35 mm
on both sides. A restrained endpoint did reduce the projected overlap
to 4,291 and 4,108. Both partial candidates increased sternoclavicular
triangle contacts on the way to the endpoint, despite their acceptable
endpoint checks. All three diagnostic masks and the JSON reproduced
byte-for-byte on a second run.

The chest wall proxy follows the original rib-near sample patch, not a
newly chosen nearest patch after moving the bone. Its 3, 5 and 8 mm
sensitivity values are numerical screens, **not clinical thresholds or
absolute joint gaps**. VTK triangle contacts are compared against the
native baseline; pre-existing contacts, inter-sample motion and interior
soft-tissue fit are not certified. The static BodyParts3D skin is a thin
coat. Two-axis exterior ray bounds can reject a pose but cannot establish
soft tissue validity. This is consistent with the need to model
[scapular rolling over the thorax](https://pubmed.ncbi.nlm.nih.gov/25034959/)
and the separate [clavicular and scapular motion during protraction](https://pubmed.ncbi.nlm.nih.gov/36820418/),
rather than applying the same yaw to the whole chain.

Next, fit a scapular sliding trajectory to the ipsilateral rib cage
while re-solving the SC/AC attachments and retaining the glenohumeral
relationship. Only then fit a matching deforming shoulder/arm exterior
and verify the same anatomy in the room and acquired radiograph. Do not
promote either an isolated endpoint or a projection-only correction.
No UI, patient geometry, acquisition or clinical qualification changes.

## Reproduce

In a development checkout with verified chest packs staged, run
`node scripts/import-anatomy-models.mjs`, then:

```sh
python scripts/review-pa-shoulder-motion.py \
  --output build/pa-shoulder-motion.json --images build/pa-shoulder-screen
```

Local run: NumPy 2.3.5, SciPy 1.17.0, VTK 9.3.1. The diagnostic masks
are not radiographs, and no generated packs or masks are committed.
