# AP abdomen: real source bounds instead of a generic box

The former abdomen guide aimed at a fixed 80% rectangle on the
35 × 43 cm receptor. At neutral, the old 280 × 344 mm window includes
both kidney boxes but only 67.0% of the source bladder's projected
bounding box. The bladder bounds extend from 311.55 to 424.20 mm down
the receptor; the old guide ends at 387 mm.

The optional guide now projects the recorded left kidney, right kidney
and bladder segmentation extents from the same density pack and
through the same patient and focal-point geometry as exposure. The
bounds include half a source voxel around each extremum. They move with
patient positioning, tube angle and SID. The preview and manual
critique identify a particular landmark box as in the field, partly
outside, outside, or beyond the receptor. The guide does not move the
patient, open the collimators, or change how the radiograph is rendered.
The named boxes do not prove the full abdominal area of interest is
included or that any organ is diagnostically visible.

The lower hips meet the first slice of the pinned source. This model
does not verify the pubic symphysis; widening the field cannot create
missing source anatomy. That limit remains visible even with all three
boxes within the field. The [RCR abdominal image-quality audit](https://www.rcr.ac.uk/career-development/audit-quality-improvement/auditlive-radiology-templates/the-image-quality-of-abdominal-radiography-qsi-ref-xr-503/)
is a reference for clinical image review, not a pass assigned by this
geometry guide. The guide is withheld during independent manual review
until the learner submits their own judgement.

The geometry regression verifies the pack hash, checks existing source
mask bounds, and tests every box corner against the inverse acquisition
ray in neutral and displaced/angled setups. Extending only the old
inferior field edge produced 4,940 attenuating detector samples inside
the bladder-bound strip where there had been no exposure. Common rays
are bit-exact; those samples include other anatomy and are not a bladder
visibility count. Production-browser comparisons at 390 and 1280 px
verify closed jaws, independent guide and review paths, cut-off due to
position versus jaws, and unchanged ordinary abdomen and pelvis images.

Reproduce with `node --import tsx scripts/validate-abdomen-landmark-guide.ts`
on generated assets. Build both versions with the same assets and run
`ABDOMEN_LANDMARK_BASELINE=/path/to/parent/dist node scripts/validate-abdomen-landmark-browser.mjs`
for matched browser evidence.
