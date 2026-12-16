# Ankle flexion: local bone anchors stop escape but can fold tissue

**Offline experiment.** The exact pinned live ankle pack, neutral exterior and hinge bone transforms were retained. [The first audit](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/120) found fibula escape, and a global shift exposed the heel. This trial applied compact spatial support centred on the distal fibula, with separate talus and heel anchors protecting their baseline motion. The same weight field was applied to skin and internal soft tissue. It was not used on bone.

The widest protected trial contained all 26,617 sampled bone vertices in both test directions at all 14 poses, including −35°/+60° (baseline misses: 72/90). But at +60° it reversed the local deformation at 290 of 35,484 skin samples and 704 of 18,917 internal samples; at −35°, 13 skin and 107 internal samples. The minimum determinant at +60° was −0.943 (independently checked by finite differences). Narrower trials either retained escape or also reversed local deformation. No candidate passed both checks across the tested range.

A positive result at an individual angle is not a qualified range. These checks do not measure penetration, triangle intersections, bone contact, clinical anatomy or image quality. Do not expose, crop, smooth or limit the live model based on this experiment. A new candidate would need a monotone angular deformation with explicit near-bone constraints, collision/contact verification and shared room/attenuation captures; do not just widen this blend again.

Run `node --import tsx scripts/review-ankle-local-anchors.ts` on the prepared source pack. No application, deployment workflow or user controls are affected.
