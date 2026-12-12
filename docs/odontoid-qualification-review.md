# Open-mouth atlas review and positioning-only boundaries

The released simulator uses the regional cervical atlas for the open-mouth
view and cannot open the jaw. The held replacement was screened with the same
pinned atlas's C1/C2, cranial bones, separate dentition and bilateral
temporomandibular joint centres. The script re-expresses the regional packs
in their common source frame, de-duplicates shared bones, moves only the
mandible and lower teeth, and verifies that fixed bone and detector support
do not move. It renders bone-only projections through the same ray engine.
This is an offline study; the candidate geometry never enters the app.

`node --import tsx scripts/review-odontoid-atlas.ts` writes the study and
three matched bone-only images after regional assets are prepared. Of 264
combinations tested (including duplicate closed controls), none clears both
the approximate dens and C1 lateral-mass regions. Neutral perpendicular rays
leave 0 of 131 dens-region detector samples clear of fixed head bone even
when the lower jaw is open. The best combined sensitivity case clears
95/135 dens-region samples and 632/813 atlas-region samples; this is
**not** an acquisition prescription or a valid pose. The masks are geometric
overlap checks based on atlas landmarks, not diagnostic image scores.
Fixed head bone here includes the skull and facial bones other than the
moving jaw, with upper teeth tracked separately. Candidate opening and
glide are test inputs, not a validated TMJ trajectory. Skin, airway,
tongue, atlas–skull motion and collision are not qualified.

The clinical target is a perpendicular AP beam through the visible mouth
window, C1 lateral masses and the dens without obscuring teeth or skull base.
See the [University of Missouri clinical preceptor guide](https://umsystem.pressbooks.pub/proceduresrev/chapter/cervical-spine/#:~:text=AP%20Open%2DMouth)
and the [in-vivo mandibular motion study](https://pubmed.ncbi.nlm.nih.gov/32783637/).
Do not adjust the tube angle purely to maximise this provisional mask or
erase overlapping structures digitally. Next anatomical gate: fit the
source-specific head/upper-spine alignment and a registered jaw/lip/oral-air
model, then compare bone clearance and matched image appearance.

In the meantime, the open-mouth cervical and unqualified lateral chest
views still permit setup, collimation and exploratory manual/preset
exposure. They now explicitly show that the preview cannot assess anatomy,
cannot award image practice credit, and cannot open automated coverage
feedback. The full practice workflow stays available for the same exams'
other projections; the earlier research-only chest import stays non-credit.

## Fixed-beam follow-up: head moves, neck stays registered

The first sweep moved the lower jaw but left the skull rigid. The 12 December
follow-up holds the beam perpendicular and adds independent sagittal head
motion about an estimated pivot. The estimate uses paired native occiput
(TA2 552) and atlas (TA2 1038) contact patches. The surface-witness separations
are 1.24–5.29 mm; they are not measurements of joint spacing or a validated
centre of rotation. The bone input is unchanged (combined little-endian
float mesh SHA-256 `938622f3686b73cb066412cb79f43f650bb0b3823433006d445821f56783df16`).

The 84 fixed-position trials preserve exact cervical vertices and the same
target pixels at one beam setting. Mandible and lower teeth retain their
relative geometry. Forty trials add native vertex intersections between C1/C2
and the occiput, and 32 overlap the detector housing; those totals can overlap.
A second set of 33 open-jaw trials with no added sampled bone overlap allows
the entire specimen to clear the finite housing when needed, never moving
the skull or cervical target independently to avoid equipment.

| Comparison | Unobscured dens samples | Unobscured C1 lateral-mass samples | Result |
| --- | ---: | ---: | --- |
| Open jaw, neutral head and fixed beam | 0/131 | 32/667 | Fixed bone remains in the way |
| Best fixed-position sensitivity (before screening) | 109/131 | 564/667 | Crosses the housing top by 5.54 mm |
| Best re-seated open-jaw candidate | 109/132 | 565/669 | Clears the housing, but neither target is fully clear |

The best re-seated candidate still has 23 dens samples overlapped by fixed
head bone; 104 C1-region samples are overlapped, including upper teeth and
fixed head bone. Counts by obstacle can overlap each other. The partial
opening is visible in the bone-only projections, but the mouth outline is not
enough to confirm the dens or the lateral masses. These are geometric masks,
not quality scores, and sampled vertex counts do not qualify continuous
motion, the full TMJ, articulation, skin, airways or lips. The lab still
offers this view for non-credit setup practice only. A model with a verified
cranio-cervical relationship and a registered oral opening is the next gate;
do not force a pass with angulation, a digital erase or more detector lift.

The review command also writes `head-pitch-screening.json` and matched
`fixed-beam-*.pgm` exposures to the selected output directory.
