# OM and OM30: what stops the face before both patches meet the Bucky

The existing closest-safe control protects every triangle in the shared
posed source, not just the visible synthetic skin. [Clark’s positioning
reference](https://uniniger.edu.ng/wp-content/uploads/2025/07/Clarks-positioning-in-radiography.pdf#page=278)
describes nose and chin contact and the appropriate radiographic baseline.
The simulator's head extension and rotation controls are atlas-axis
angles, not a measured clinical baseline. Changing the defaults to seek
a pair of smaller gap numbers would not establish the clinical view.

## Same-source witness

The exact production facial pack is projected against the existing
180 × 240 mm receptor with the closest-safe setting (0.25 mm safety
clearance). The test measures existing synthetic skin patches and
independently identifies the actual limiting triangle vertex. It checks
86 centreline 1° pitches, 342 pitch/rotation combinations at 5° spacing,
and 45 points with 1° spacing around the coarse best candidate. Centring
and the physical receptor remain fixed. These are sampled witnesses, not
a proof over continuous head motion.

| Model setup | Nose patch gap | Chin patch gap | Closest skin point | Layer actually stopping motion |
| --- | ---: | ---: | ---: | --- |
| 45°/0°, existing angle, closest safe | 44.65 mm | 0.25 mm | 0.25 mm | Skin envelope |
| 9°/0°, smallest maximum gap at zero rotation | 13.65 mm | 13.32 mm | 12.01 mm | Nasal septal cartilage |
| 7°/−43°, smallest maximum gap in local refinement | 6.87 mm | 6.85 mm | 0.48 mm | Right major alar cartilage |

The two cartilage labels are 946 and 940 in [Terminologia Anatomica,
Part 2](https://fipat.library.dal.ca/wp-content/uploads/2020/09/FIPAT-TA2-Part-2.pdf).
At 9° the retained septal cartilage is roughly 11.76 mm farther towards
the receptor than **any** point on the synthetic skin. No skin-only
or finite-panel change can make that cartilage vertex safe at the
relevant sampled pose: the limiting vertex is already over the
physical panel. At 7°/−43° the head is rotated far away from the
centreline and both patches still sit clear. The original 45° result
is instead limited by the envelope at the chin. No contact-like
preset is justified by these states.

On the real projector, 45°/0° versus 9°/0° with all exposure factors,
detector, and field fixed changes more than half the primary cells in
both OM and OM30. The registered lower orbital rim moves more than
20 mm on the detector in both. Thus lowering the model angle isn't a
contact-only change; it substantially changes the X-ray geometry.

Do not ignore cartilage for contact, erase its attenuation, or pad the
visible nose until both numbers look right. The next anatomy candidate
needs a registered native exterior and paired nasal/oral structures
and must preserve the orbital projection independently. No pose,
surface, acquisition, guidance, scoring, or production change was made.

Run `node --import tsx scripts/review-facial-two-point-contact.ts` with
the prepared, pinned production pack. Set `FACE_OFFLINE_EVIDENCE`
to an existing folder to save the four unaltered radiograph buffers.
