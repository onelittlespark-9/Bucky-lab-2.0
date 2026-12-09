# Upper arm: keep the shared pose in front of the detector

The local central contact band alone was not sufficient for the partly
cropped shoulder and humerus atlas. In the default lateral humerus view,
the skin entered the finite tabletop detector housing and extended
97.45 mm behind its front. The old projection traced that same impossible
geometry. Rotated shoulder AP and humerus AP could also touch or penetrate
the detector.

Before splitting display from acquisition, move the whole source toward
the focal spot by only as much as it needs to clear the receptor plane.
The minimum allowed depth is 0.25 mm, a numerical margin rather than
a clinical spacing recommendation. The room and tube's-eye and the
attenuating skin, bones and muscles all share the correction. It does
not rotate or articulate anything, change in-plane centring, move the
tube/field or add a second patient. Neutral AP poses already clear the
plane; their model and exposure are unchanged. Other regions are not
changed by this batch.

| Tested setup | Old skin depth in detector housing | New depth |
| --- | ---: | ---: |
| Shoulder AP, +40° model rotation | −27.54 mm | +0.64 mm |
| Humerus AP, +40° model rotation | −47.02 mm | +0.25 mm |
| Humerus lateral, default | −97.45 mm | +0.25 mm |

The measurements use the finite footprint and clipped skin triangles,
rather than only vertices inside the display frame. Projected exposure
line integrals change with the physical correction while the collimation
mask stays identical. Projection magnification can increase as anatomy moves closer to the
focal spot and farther from the detector. This is clearance, not a
biomechanical contact solver, a bent-elbow lateral, or clinical validation.
The original arm and torso mesh is still rigid and partially cropped.

```sh
node --import tsx scripts/validate-upper-arm-detector-support.ts
UPPER_ARM_BASELINE_URL=http://127.0.0.1:4202 \
  BUCKY_BASE_URL=http://127.0.0.1:4203 \
  UPPER_ARM_EVIDENCE_DIR=/tmp/upper-arm-proof \
  node scripts/validate-upper-arm-support-browser.mjs
```
