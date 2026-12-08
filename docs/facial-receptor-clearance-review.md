# OM and OM30: physical model clearance

[Clark's positioning reference](https://uniniger.edu.ng/wp-content/uploads/2025/07/Clarks-positioning-in-radiography.pdf#page=278)
describes nose and chin contact with the Bucky and checks the radiographic
baseline. The simulator's head-extension control is rigid rotation of the
atlas, not a measured orbitomeatal-baseline angle. The previous workspace
moved the head and receptor alignment but gave a generic stand-off rather
than letting the learner change distance independently.

The draft exposes a Head clearance control for both views. It moves the
same rigid head towards or away from the detector plane. Setting zero
means the closest safe position, with a 0.25 mm numerical margin; it does
not force anatomical contact. The bound uses the nearest vertex over the
whole shared model, not an optical-only surface or the chosen nose/chin
points. All triangles stay on or above that supporting plane. The coverage
guides, room, tube eye and acquisition consume the shifted pose. There is
no geometry deformation, automatic tilt, aperture change or separate CT.

The nose and chin readings are distances of the closest model envelope
sample in each manually reviewed neutral-frame patch, restricted to
samples over the physical receptor. A fully off-detector region does not
display a numerical gap. These are approximate references on synthetic
skin, not measured landmarks from an acquired patient. They appear with
the opt-in setup guide and only after the learner submits an independent
manual image review in an unaided attempt.

| Same 45° model rotation in OM and OM30 | Nose | Chin |
| --- | ---: | ---: |
| Existing untouched 8 mm starting position | 52.40 mm | 8.00 mm |
| Closest safe position | 44.65 mm | 0.25 mm |
| 30 mm withdrawn | 74.40 mm | 30.00 mm |

The current geometry cannot achieve nose and chin contact at the default
head angle by translating the head alone. The closest pose still leaves
the nose 44.7 mm from the detector. Moving it further would penetrate the
chin. A simple sagittal sweep on the synthetic exterior found a near
tie between the two patches at a much smaller model tilt; no alternate
clinical preset was chosen or claimed. True combined contact needs a
verified source exterior and a source-measured anatomical baseline, not
a cosmetic shift of the nose or an arbitrary lower head angle.

The targeted regressions verify the rigid offset and detector masks,
change in simulated exposures with depth, coverage reprojection, off-panel
markers and unchanged default acquisition. Chromium checks phone and desktop
viewports, closed jaws, live assisted clearance feedback, and the manual
review path. Unchanged controls were Cervical AP and Shoulder AP.

## Reproduce

`node --import tsx scripts/validate-facial-contact.ts` (also in the build).
With the app built, `node scripts/validate-facial-contact-browser.mjs`.
Compare default exposures to the previous build with
`FACE_GUIDANCE_ONLY=1 FACE_BASELINE_DIST=/path/to/baseline-dist node scripts/validate-facial-browser.mjs`.
