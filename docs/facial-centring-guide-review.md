# Separate field centring from anatomical coverage in OM and OM30

The old teaching guide used the same central 80% rectangle for both views
and assessed centring against that rectangle's midpoint. It did not follow
head extension or the change from a horizontal to caudal beam. Learners
could be told that a field was centred even when it missed the lower
orbital level in the posed head.

The draft positions two different visual guides on the same detector:

- A cross at the projected midpoint of the two approximate lower orbital
  rims. It follows the actual patient, tube angle and SID.
- A dashed coverage box around the projected left/right maxillae,
  zygomatic and nasal bones and the anterior lower frontal strip, plus a
  6 mm teaching margin. It is independent of that centring cross.

The lower orbital reference level comes from the OM and OM30 descriptions in
[Clark's Positioning in Radiography, Facial bones](https://uniniger.edu.ng/wp-content/uploads/2025/07/Clarks-positioning-in-radiography.pdf#page=278).
The two rim points are approximate surface samples identified in the pinned
DVC/Z-Anatomy atlas, not clinician-annotated orbit landmarks. Each uses a
barycentric point inside one of the actual maxillary triangles (indices
19464 and 19871, approximate source X ±30 mm and Y −16 mm). Both triangles'
layer identities and all vertices are checked before using the guide. No
marker is shown for an unrecognised pack. The coverage box is a limited
source-derived proxy, not segmentation of the complete sinus and orbit
regions. The margin does not prescribe a clinical aperture.

On the unchanged 18 × 24 cm receptor, the model's neutral 45° pair projects the
cross about 30.6 mm above detector centre in OM and 22.7 mm below in OM30.
The point visibly follows a head pitch change and is not the midpoint
of either aperture. If the posed guide extends off the detector, the
visible box is clipped for display only and a warning appears; the full
unclipped target remains in the coverage calculation.

An independent manual attempt with a 150 × 40 mm aperture centred to
within 0.5 mm of the cross captures only 37.4% of the OM coverage box and
41.2% for OM30. Moving the head laterally outside the receptor leaves only
36.8% of each target covered even with the entire receptor open. The
critique measures distance from the new point and judges rectangular
coverage independently. The optional guide does not move the head or
tube, open the jaws, change an exposure or appear during an independent
manual attempt. It compares the field centre actually selected by the
learner rather than claiming a separately tracked physical central ray.

Both real exposures and unaided positioning views are byte-identical
to the previous draft when acquisition settings are held fixed.
Browser tests at 390 and 1280 px check guided pose changes, off-detector
warning, closed jaws, unaided manual assessment and the captured field.
This teaching geometry change does not qualify facial anatomy, clinical
projection matching, nose/chin contact or material segmentation.

## Reproduce

Run `node --import tsx scripts/validate-facial-guidance.ts`, part of the
build. Use `node scripts/validate-facial-guidance-browser.mjs` against
the built app. Verify unchanged unaided outputs with
`FACE_GUIDANCE_ONLY=1 FACE_BASELINE_DIST=/path/to/baseline-dist node scripts/validate-facial-browser.mjs`.
