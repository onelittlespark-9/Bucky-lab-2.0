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
