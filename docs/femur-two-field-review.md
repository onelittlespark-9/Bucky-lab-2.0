# Femur: two overlapping fields and shared outer surface

The previous AP and lateral defaults showed the shaft while clipping both ends.
The native femur by itself projects roughly 494 mm AP and 501 mm lateral at
neutral 110 cm SID against a 430 mm detector. A simple re-centre cannot recover
both ends in one image.

The draft keeps the physical 35 × 43 cm detector and the same femur and
neighbouring bones in the positioning room, tube's-eye view and acquisition.
The regional soft tissue now uses the closed interpolated envelope, rather than
grid faces. Packed connective surfaces remain in the exposure; they do not
seed stray exterior ridges. The full shared regional surface stays in front of
the receptor, using the same depth offset for both fields.

## Learner path

1. In Radiography → Femur, choose AP or Lateral. Start at **Proximal (hip end)**.
2. Position and collimate manually. The optional recommended area follows
   the projected source femur, nearby hip landmarks and shaft overlap.
3. Expose and review. **Save this field** becomes available only when the
   selected field and receptor contain the geometry target. A saved image
   is not a clinical assessment or practice credit.
4. Choose **Distal (knee end)**. The patient shifts longitudinally and the
   collimators close. Position, collimate and expose again. The distal guide
   includes the distal femur, patella, proximal tibia and overlapping shaft.
5. Save the distal field and inspect both actual detector images side by
   side. A single cut-off view is never treated as a whole-femur exam.
   Changing axial rotation clears the pair; position and acquisition settings
   for each field otherwise remain adjustable. The two fields are not
   stitched or represented as a single exposure.

## Reproduced geometry and limits

- One closed outward 46,320-triangle surface; all 45,090 native bony vertex
  records contained. Original internal positions and layers are unchanged.
- Neutral AP/lateral and each at ±15°: no detector penetration (≥0.25 mm
  everywhere in the detector footprint). All femur vertex records are in
  at least one of the two fields. All 1,537 samples in the central 109 mm
  shaft band are in both; each projected field target with an 8 mm margin
  fits the unchanged detector. Nominal positions are −105 and +105 mm.
- Lateral shaft p95 edge ripple at 0° goes from 1.439 to 0.053 mm; at ±15°
  from 0.693–1.121 mm to 0.040–0.048 mm. The AP summary patch was already
  close to flat and is not used to claim a p95 improvement. The measured
  central projected envelope area stays within 4.5% across these poses.
- Both fields produce real attenuating pixels; independently narrowed
  collimation masks the correct rows. A small acquired field is not savable.
  Exact saved image bytes match the respective exposed frames, not a new
  render or an overlay. Neighbouring Hip AP and Knee Lateral are unchanged.
- The source remains regional and synthetic, not articulated as a whole
  human. Native acetabular profile, femoral neck rotation, lateral condylar
  superimposition, fine cortical/trabecular contrast and expert clinical
  comparison are still open. The separate whole-body source prototype
  and its 60 cm review frame are not loaded in the app.

Checks: `node --import tsx scripts/validate-femur-fields.ts` (also a build
gate), `node scripts/validate-femur-browser.mjs` (against Vite at 4177;
set `FEMUR_BASELINE_URL` for exact neighbouring controls), and
`node --import tsx scripts/validate-all-projection-browser.mjs` (production
preview after the repository build).
