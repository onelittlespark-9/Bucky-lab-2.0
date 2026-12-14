# AP hip: position either of the native hips

The AP hip room previously started at one lateral offset, over the atlas's
left hip. On the 240 × 300 mm detector at 110 cm SID and neutral yaw, the
existing source estimates place the left head at −25.87 mm from the detector
centre, and the right head at −176.01 mm, beyond that detector's left edge.
This is a start-pose problem, not missing right anatomy.

The left start and exposure are unchanged. Selecting Right uses the bilateral
pack's registered midline (−90 mm) to reposition the **whole** native patient
180 mm before whole-patient yaw. The right head is then at +25.87 mm. Bone,
soft tissue and skin are all transformed together, including table clearance;
the app does not mirror a left image or swap in a CT volume. A side switch
clears the prior exposure and closes the collimators while leaving the chosen
technique available for the next attempt. A digital side caption identifies
the selection; it is not a physical exposure marker.

On both sides, at neutral and ±15° whole-patient yaw, the opposite isolated
femur contributes no detector samples above the test threshold with the full
240 × 300 mm field. These are model-specific sample counts, not a clinical
coverage criterion. Finite manual exposures on both sides were exercised in
Chromium and WebKit at 390 and 1280 px. At 0° and 20°, matched left setup
and acquired canvas pixels are bit-identical to the previous app.

This is separate from the adapted horizontal-beam exercise (which has a
different detector geometry and still needs an articulated opposite leg).
The AP hip still lacks independent femoral rotation and a qualified
femoral-neck/greater-trochanter profile. Whole-patient yaw is labelled as such.
See [original research on rotation and projected femoral offset](https://pubmed.ncbi.nlm.nih.gov/24954484/)
for why rotation and projection geometry matter; this simulator does not
estimate a patient's true offset.
