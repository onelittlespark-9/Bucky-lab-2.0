# Foot: recover missing registered calf anatomy

The existing Foot source selector kept the full tibia and fibula but
skipped calf muscles whose lowest point was above 90 mm in the atlas.
In the oblique positioning view this produced a large see-through
opening inside the projected calf contour. At +25° rotation in the
lateral view, the missing tissue also left a split at the proximal end.
Neither was caused by skin lighting or the collimator.

The DP, oblique and lateral Foot examinations now include the whole
native atlas layers `ta2-2658.l`, `ta2-2659.l` and `ta2-2660.l`
(4,936 triangles, Z-Anatomy under the pinned source credits, CC BY-SA
4.0). The same regional registration and pose feed the room, tube’s-eye
and exposure. No CT volume or display-only patch was introduced. The
shell grid grows by whole cells without shifting its lattice under the
ankle and toes. The original bones and other source layers are retained.
The distinct Ankle and Tibia/fibula packs are byte-for-byte unchanged.

## Evidence

- In the fixed comparison grid, 7,876 points inside the newly included
  native calf anatomy were previously air; all are inside the updated
  envelope. No previously occupied sampled point was removed, and all
  sampled distal paths below pack Z = 80 mm were unchanged. The older
  73 toe-gap witnesses are retained.
- One closed outward-wound shared shell, 172,608 triangles and 258,912
  paired edges. Matched room screenshots at 390 and 1280 px show the
  main oblique hole gone and a continuous proximal outline in the
  checked rotated lateral pose. The outer skin is still inferred; this
  does not establish accuracy of fine shape, texture or joint motion.
- Actual DP, oblique and lateral exposures retain the assigned field.
  At neutral they retain all 27 target bone layers, with 9,796, 731 and
  168 changed attenuation samples respectively against the old source.
  The +25° lateral pose remains a positioning error; the updated
  surface resolves to 8 mm above the finite tabletop and about 53 mm
  above the detector housing rather than snapping to it. This is a
  simulator clearance number, not a clinical positioning recommendation.
- This is a geometry correction, not clinical qualification. The
  individual projection evidence states remain at functional baseline.

## Reproduce

Run `npm run build` (includes the native-source, field and 162-pose
support gates), then `node scripts/validate-foot-table-browser.mjs`.
Set `FOOT_SCREENSHOT` to a path prefix to capture paired room and X-ray
images. The previous pack can be rebuilt from main at `ffccb0d9` and
used with `FOOT_BASELINE=1` for matched comparisons.
