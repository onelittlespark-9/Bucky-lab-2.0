# Hand: separate true source intervals before deriving skin

Default oblique showed thin artificial strips across finger gaps. The tube's-eye
mask and matched detector rays show that these were in the skin geometry,
not a shading artefact or normal superimposition. At native y=82.3 mm,
z=−12.2 mm, one packed soft-tissue layer has true X intersections at
−26.68, −23.39, +32.43 and +34.73 mm. Filling the entire layer's span
filled an approximately 55.8 mm gap between the two intervals.

Only that named seed in the Hand route now fills paired crossings. Duplicate
crossings are collapsed and odd rows retain sampled surface voxels without
inventing a continuous span. Native geometry, ligaments, and the shared rigid
contact transform are retained. The corrected outer shell is still the
same surface used for positioning and attenuation. Wrist is unaffected.

At unchanged detector settings and oblique support, five measured bridge pixels
became air in both the optical preview and primary exposure. The shell is
one closed component, 218,632 triangles compared with 219,616 before,
and tested source bone containment is maintained. Existing longitudinal
digit-gap and flexion checks remain in the repository build. The fix makes
no claim of clinical validation or a realistic whole-patient skin model.

## Residual middle-of-finger band

After the first repair a distinct, lower strip stayed visible. At native
y=73.1 mm and z=−2.3 mm, the second packed layer `ta2-2487.l` has
intersections at X = −2.23, −0.58, +4.49, +6.02, +35.12 and +36.35 mm.
This is three occupied intervals, not a single continuous span. The
Hand-only interval fill now covers both independently verified labels.

Compared with the first repair, the new tube-eye and primary exposures
show air at three more witnessed rays (columns/rows 105/41, 108/41 and
108/42 on the 180×240 frame). The prior five remain clear, and the proximal
continuous tissue is retained at 108/54. All native geometry is unchanged,
the new shell remains one closed component (218,120 triangles), and the
existing sampled bone containment, flexion and digit-gap checks pass.
No change to the detector mask, wrist or clinical qualification.
