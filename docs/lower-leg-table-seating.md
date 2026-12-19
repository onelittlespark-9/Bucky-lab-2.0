# Seat the AP and lateral lower leg on the finite support

The long lower-leg model was initially offset from the infinite detector
plane, not settled against the equipment it overlapped in the 3D room. In
the starting AP and lateral presets the exact skin-to-support gaps were
8.000 mm and 10.577 mm. The shared finite-support solver that already seats
the Femur now seats Tibia/fibula too, before dividing the pose into room,
tube-eye, teaching/coverage and acquisition views.

At both starting poses the gap becomes the same 0.25 mm numerical margin.
Across 90 tested combinations inside the controls, one rigid depth shift
preserves internal positions relative to the skin, actual angles, and
field coordinates. Off-table and horizontal-beam fixtures do not move.
At the default 350 × 430 mm detector and identical technique/field, actual
primary ray values change as expected from the new model-to-detector
distance (33,264 AP and 38,669 lateral cells changed by more than 0.01).
Field masks are identical. The exact stock images are not preserved.

Both simulated knee and ankle have their usual existing independent review
feedback. The default knee-end target still extends beyond the detector
in these fixtures. This does not fix source truncation, jointly certify
the two ends, change technique, or qualify a clinical projection.

```sh
node --import tsx scripts/validate-lower-leg-table-seat.ts
BASE_URL=http://localhost:4222 LOWER_LEG_BASELINE=http://localhost:4221 \
LOWER_LEG_VERIFY_SEATING=1 node scripts/validate-lower-leg-joint-browser.mjs
```
