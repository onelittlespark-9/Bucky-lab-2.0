# Seated shoulder: independent receptor tilt

Open **Radiography → Adapted views → Seated shoulder · Tilted receptor**,
or select the card in the Shoulder section. The chair, caudal beam, and
finite receptor have independent controls. The side view measures the
actual projected beam segment, and the receptor face shows the same
intersection in local coordinates. It separates joint centring,
receptor centring and beam incidence.

- The worked geometry takes the requested 45°/45° example as a
  simulator fixture. At both angles the centre ray passes through the
  schematic joint and the receptor centre, normal to the detector.
  Restore the receptor to upright without moving anything else: the
  centre still lands at centre, but the ray is now 45° from normal.
- Raise the receptor centre 180 mm with the beam fixed. The upright
  sheet misses the finite panel (180 mm off centre); the tilted case
  lands 127.3 mm from the centre on its 150 mm half-height. This is
  a test of the actual rotated plane, not a rotated SVG decoration.
- Changing chair height moves the shoulder alone. An overlap warning
  checks the finite panel against the drawn torso box. It does not
  check the complete patient, chair, or equipment, or approve a setup.

This is **positioning only**, with no left/right pose, actual anatomy,
exposure, reference image, or practice credit. It is separate from both
the upright-receptor Garth exercise and a true axial acquisition. The
[apical oblique study](https://pubmed.ncbi.nlm.nih.gov/3495969/) and the
[modified trauma axial clinical illustration](https://pmc.ncbi.nlm.nih.gov/articles/PMC10258643/)
illustrate distinct projections; neither validates this tilted panel
schematic or turns it into a clinical protocol. No figure is reused.

Run `node --import tsx scripts/validate-seated-tilted-shoulder.ts`
and `node scripts/validate-seated-tilted-shoulder-browser.mjs`.
The browser test covers both engine/viewport sizes, search, equipment
independence, keyboard input, unchanged practice counts and a separate
standard AP shoulder exposure with the jaws initially closed.
