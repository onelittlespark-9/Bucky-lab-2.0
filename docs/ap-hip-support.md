# AP hip: tabletop and detector contact

The neutral paired hip source has no collision. At +40° whole-region
rotation it previously extended 55.24 mm behind the housing front. The
AP hip now uses the smallest common depth translation that clears the
actual finite housing and tabletop, with 0.25 mm of numerical separation.
Complete triangles are clipped to each support footprint before comparing
depth, so neither a triangle crossing an edge nor a part beyond the finite
table is mistaken for a vertex-only collision.

The exterior, bones and soft tissues are moved together before the teaching
targets, tube-eye view and exposure are calculated. This is real simulation
geometry: the aperture does not change, but the +40° world-state correction
changes 31,040 primary samples by more than 0.12 line-integral units.
The neutral state is unchanged. The existing adapted horizontal-beam hip
positioning-only workflow is outside this correction.

The skin is inferred and this is rigid regional rotation, not independent
positioning of the femur, leg or whole patient; contact clearance does not
clinically validate the projection or imply a prescribed physical gap.

Regression: `node --import tsx scripts/validate-hip-envelope.ts` checks
28 rotations/translations, finite tabletop cases and unchanged aperture.
For the actual exam entry path on touch and desktop Chromium, use
`scripts/validate-ap-hip-support-browser.mjs` against the preview with
`BUCKY_BASE_URL` and optionally `AP_HIP_BASELINE_URL`.
