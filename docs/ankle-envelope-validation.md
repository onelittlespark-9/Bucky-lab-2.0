# Shared ankle surface validation

The baseline ankle shell was already one connected component. Its coarse block-face extraction nevertheless left 79 edges shared by four triangles and a visibly serrated surface at the foot–lower-leg transition. This is not evidence that the underlying bones were detached. The ankle now uses an interpolated exterior of the same synthetic soft-tissue volume with extra smoothing within 66 mm of the registered hinge, tapering into the original shapes. No new anatomy assets or patient measurements are used. Both positioning views and the attenuation engine use the same posed shell. Other regions retain their previous extraction.

## Validation and scope

- The synthetic ankle exterior is one closed, consistently oriented mesh (75,396 triangles), with no non-manifold edges at 0.01 micrometre vertex matching in the source mesh. A two-part synthetic fixture confirms nearby, truly separated structures are not bridged.
- At default positioning, all 3,545 sampled near-joint bone vertices are inside the skin. Across AP, mortise and lateral and six tested flexion settings from -35 to 60 degrees, joint-region bone containment does not regress; limited protrusion remains at extreme settings. Relative skeletal articulation is unchanged and the common receptor-depth shift stays below 3 mm.
- Matched mobile renders used the app’s preset exposures and full receptor aperture, not clinical collimation. AP, mortise and lateral all display the new contour in room, tube's-eye and exposure. Detector-image mean absolute grayscale changes were respectively 1.69, 1.49 and 1.82 levels out of 255 over the full frame. These changes are expected because the optical and attenuating envelope is shared. Foot DP and lateral forearm are pixel-identical controls.
- This is a local geometry and regression checkpoint, not clinical radiograph or projection qualification. Talar overlap, implant/collision checks, ankle hinge calibration and an anatomically fitted patient remain separate work.

Run `node --import tsx scripts/validate-ankle-envelope.ts` after anatomy generation. Use `scripts/capture-projection-evidence.mjs` with `ankle-ap ankle-mortise ankle-lateral foot-dp forearm-lateral` to reproduce the matched mobile capture.
