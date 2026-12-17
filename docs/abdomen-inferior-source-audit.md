# AP abdomen: distinguish the jaws, detector and native inferior edge

The current optional guide correctly reports coverage of the two kidney
boxes and the bladder box, not of the whole abdomen. The [RCR abdominal
image-quality audit](https://www.rcr.ac.uk/career-development/audit-quality-improvement/auditlive-radiology-templates/the-image-quality-of-abdominal-radiography-qsi-ref-xr-503/)
includes the pubic symphysis as an inferior coverage landmark. A bladder
box that fits is not evidence that this landmark is visible.

## Source evidence

The pinned PyVista s1397 archive reproduces all 6,988,800 source voxels
(byte-for-byte after the existing HU clamp and integer conversion). The
registered AP abdomen pack starts at archive slice 0, not an inferior
clip introduced by the app. Its existing exterior suppression sets
2,325,899 samples in the retained slab to -1000 HU and changes no
other sample to a different value. The retained first slice contains
349 samples above 250 HU. Independent original labels hit slice 0
in both hips (152 left, 157 right) and both femurs (179 left, 180
right). The bladder first appears at slice 16 in the native mask.
There is no identified symphysis mask in this archive. These facts
show that the original acquisition boundary crosses the lower pelvis
and femurs; they do not prove whether a particular part of the
symphysis is present. There is no earlier slice in this archive to
restore by enlarging the packed slab.

## Detector witness

Use the actual shared pose, 350 × 430 mm receptor, 110 cm SID,
73 kVp, 25 mAs, grid, and no simulated quantum noise. Open only
the inferior field edge from detector row 380 mm to 430 mm.
All 133,000 common primary rays agree exactly at each position.

| Fixture | Bladder box ends at | Captured tissue rays crossing the lower source face | Last row with primary line integral above 0.1 | Additional attenuating rays by opening lower field |
| --- | ---: | ---: | ---: | ---: |
| Neutral | 424.20 mm | 384 | 429 | 17,500 |
| Model translated +75 mm superiorly | 330.98 mm | 13,021 | 392 | 3,493 |

The +75 mm translation is a simulation witness, not a positioning
recommendation. It exposes the same finite source face *inside* the
receptor instead of mainly at its edge. About 600 rays meet >250 HU
at that face; no further caudal tissue appears on the lower 37
captured rows at the stated attenuation threshold. This is independent
of the display transfer. Widening the collimator recovers available
rays; it cannot recover the unacquired continuation. The ray counts
are sampling evidence, not a clinical cutoff or segmented landmarks.

Do not mask the boundary with display changes, assemble a lower pelvis
from another subject, or claim full inferior coverage. A candidate
fuller source must supply native continuous exterior and attenuation,
and permit verification of the projected bony landmarks in the same
positioned model. This is an offline audit only, with no product,
grading or release changes.

Reproduce with prepared packs:
- `node --import tsx scripts/review-abdomen-inferior-source.ts`
- `python scripts/review-abdomen-inferior-masks.py /path/to/s1397_resampled.zip`
- With the exact build running, `BASE_URL=http://127.0.0.1:4173 node
  scripts/review-abdomen-inferior-browser.mjs` verifies that the existing
  bladder guide and explicit source limitation remain distinct at both
  positions, with real app exposures at 390 and 1280 px.
