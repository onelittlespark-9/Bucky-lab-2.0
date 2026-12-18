# Oblique foot: the guide margin is not missing anatomy

The existing guide encloses projected foot-bone bounds plus an 8 mm
teaching margin. The same padded box used to drive the off-receptor
warning and generic “Potential cut-off” feedback. The overstated warning
can appear even with fully open jaws and all modelled foot-bone bounds
inside the receptor.

With the standard oblique pose, 110 cm SID and the 240 × 300 mm receptor,
move only the model inferiorly by 22 mm as a test witness. The last foot
bone projects to row **294.249 mm**, while the padded box ends at
**302.249 mm**. The full detector contains the bones but not the entire
teaching margin. A second capture ending at row 286 mm loses labelled
bone-bound coverage; the fully open capture adds 950 attenuating samples
in that lower strip (not all bone), with identical common primary rays.
The previous actual off-detector witness at 15° extra rotation, offset
x +24/y −28 mm, 125 cm SID and −10° tube angle still has bone beyond
row 300 (~308 mm), even with the jaws open.

The optional positioning aid now labels a margin-only overrun as such.
After the learner submits their independent manual review, the feedback
distinguishes an off-receptor bone bound, a field-clipped bone bound,
a missing teaching margin, and a fully captured guide. The check uses
detector sample footprints, including half-mm edge ties. The padded
percentage still describes the teaching rectangle only; it no longer
drives a generic anatomy warning. These bounds do not assess soft-tissue
coverage, joint alignment, or clinical adequacy. The centring cross,
geometry, acquisition, grading and credit are unchanged. DP and lateral
do not use this change.

Prepared assets:
`node --import tsx scripts/validate-foot-oblique-field.ts` checks six
poses, three coverage paths and a fractional sample edge. Run
`FOOT_OBLIQUE_DIST=/path/to/dist node scripts/validate-foot-oblique-browser.mjs`
for assisted and independent review checks at phone and desktop sizes.
