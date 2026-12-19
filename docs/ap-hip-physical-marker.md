# AP hip: physical laterality markers

The AP hip room previously displayed the selected setup side as a
digital caption, but there was no way to place a radiopaque marker
or practise capturing it. Choose L or R independently of the selected
native hip, then choose a fixed receptor location. The marker is
unplaced by default. It stays in receptor coordinates as the patient
moves. Switching native sides clears it rather than relabelling the
previous marker; a fresh attempt also clears it.

The setup glyph disappears at exposure. The same shape, intersected
with the actual field mask, attenuates primary and scatter locally before
detector readout. It is not drawn over the image. The letter does not
determine patient position, and the controls do not certify laterality.
The selected-side caption and the Learning laterality examples are
unchanged. This is a simulator model, not clinically calibrated lead.

On each native side, the full L and R contain 72 and 112 sampled cells.
Moving the sampled top edge down five rows leaves 57 and 72 respectively.
Outside the small central field the placed marker leaves zero cells and
the image is byte-identical to an unmarked exposure at the same seed.
Patient line integrals, field mask and detector primary before marker
attenuation are unchanged. Existing elbow placement and L geometry
are unchanged; no marker was added to other exams.

## Verify

Use the generated atlas Hip pack (build 370 hip.bin SHA-256
`ba739a3729fe83bd6a2402dc15776176d0bb2bb328a69fb860ea54729f4e5f22`).
The old elbow regression uses the repository elbow-left pack.

```sh
node --import tsx scripts/validate-ap-hip-marker.ts
node --import tsx scripts/validate-elbow-marker.ts
HIP_BASELINE_URL=http://127.0.0.1:4180 HIP_CANDIDATE_URL=http://127.0.0.1:4181 \
  node scripts/validate-ap-hip-marker-browser.mjs
```

The paired browser regression starts from Radiography, at phone and
desktop widths. It compares the default unmarked capture byte-for-byte,
then checks a fixed setup overlay, acquired L and R, partial and excluded
R, and reset of placement on side change and fresh manual attempt.
