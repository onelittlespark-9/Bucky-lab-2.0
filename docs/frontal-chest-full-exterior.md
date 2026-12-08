# PA and AP chest: the full registered patient surface

The familiar cut across the abdomen, arms and top of the head in the 3D
room was caused by a display crop, not missing skin in the default chest
asset. The pinned frontal chest pack already contains a complete closed
BodyParts3D exterior in the DVC and BodyParts3D acquisition frame. It is not
the separately prepared s1397 density case. The crop used 56,311 of the
203,382 skin triangles in the neutral pose, selecting triangle centres
between −255 and +330 mm relative to the chest centre. The original skin
extends from −1384.87 to +453.19 mm vertically.

The default PA and AP 3D room now uses every exact posed triangle from
that shell instead of cutting through the patient. The normal chest focus
keeps the Bucky at a useful scale. **Full patient surface** fits the camera
around the complete skin and the actual detector housing; use **Focus
anatomy** to return to the chest. Internal anatomy mode still shows the
regional tissues actually available, not a fabricated whole-body skeleton.
Every move carries the full shell with the same transform already used
by acquisition. Neither camera view changes the beam, geometry or exposure.

With the standard 35 × 43 cm receptor, the closed skin passes exact
triangle-versus-detector-housing intersection checks at the neutral
pose and at ±15° rotation with corresponding ±32 mm transverse and
±38 mm longitudinal offsets. The minimum sampled skin depth in the
housing footprint at those test poses was 3.51 mm (8.00 mm at neutral).
The outer shell can extend behind the infinite detector plane outside
the housing; the model does not implement whole-room collision detection.

Matched Chromium production captures at 390 and 1280 px check both
frontals and the existing lateral control. The new overview includes the
whole source skin and follows vertical positioning. The tube-eye preview
and standard simulated exposure are byte-identical, as is the separate
lateral room. This fixes a visible geometry cut in the PA/AP room, not the
skin texture, articulation, internal anatomy or clinical radiograph fidelity.
The source still has a rigid pose and its original surface detail.

Reproduce on prepared assets with
`node --import tsx scripts/validate-frontal-chest-exterior.ts`. For the
browser comparison build this revision and the parent with identical
assets, then run
`CHEST_EXTERIOR_BASELINE=/path/to/parent/dist node scripts/validate-frontal-chest-exterior-browser.mjs`.
