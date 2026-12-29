# AP elbow: rest the shared arm on the detector

In the default AP room the nearest part of the arm over the finite
housing sat 44.957 mm above the detector face. Both the visual patient
and acquisition used that floating pose. After the existing rotation
check, lower the complete posed AP mesh to the nearest usable support:
the finite housing or the finite tabletop. The same supported coordinates
feed the room, tube's-eye surface, teaching geometry and detector rays.

At the default AP pose the result is 0.25 mm numerical clearance,
a rigid depth shift of −44.707 mm. The field mask and source settings
stay exact, while 24,417 primary log samples differ by more than 0.01
in the fixture because changing object-to-detector distance changes
magnification and path lengths. This is not an image zoom or a cosmetic
offset. Both inboard marker positions remain clear of the default AP
anatomy and record their original 72 samples.

At extreme positions, keep the existing whole-shared-mesh front-of-
receptor guarantee instead of lowering through it. Across sixty
poses in the numeric screen, thirty-five reached the finite support
margin and twenty-five were limited by this bound. An off-table model
is not moved to the support. The 0.25 mm margin is a numerical tolerance,
not a clinical objective or check of whether each arm segment is in
contact. The lateral route, Learning reconstructions, hinge, skin fit,
technique settings, and preset angles remain unchanged. Articulation
and clinical matching are separate unresolved benchmarks.

## Reproduce

The test uses repository elbow-left.bin (build 370 SHA-256
`00d3f4f2332878849fd6dc8e5ee2b880ff16b4f14462994bfbb26b724fd706a6`).

```sh
node --import tsx scripts/validate-ap-elbow-support.ts
ELBOW_BASELINE_URL=http://127.0.0.1:4180 ELBOW_CANDIDATE_URL=http://127.0.0.1:4181 \
  node scripts/validate-ap-elbow-support-browser.mjs
```

Actual paired 390/1280 Chromium acquisitions check the new AP
geometry and an unchanged lateral control, including the lateral
tube's-eye and acquired pixels.
