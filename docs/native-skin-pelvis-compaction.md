# Compact shared native pelvis: offline geometry review

This does not change the app or restore AP pelvis assessment. It reduces
the cost of the [existing offline same-source window](native-skin-connectivity-review.md)
without adding a different mesh to the X-ray or changing the density model.

The 1.5 mm reconstruction has 3,331,776 triangles. An unrestricted reduction
to 180,000 triangles did not pass the topology and error limits. Repeatedly
expanding old topology locks also retained too much geometry (1,484,242
triangles). Instead, protect only newly detected neighbourhoods, and use mild
regularisation without moving surviving vertices after the reduction.
The 0.20 mm internal simplifier objective and the 310,000-triangle trial
ceiling are separate from the measured path tests.

The retained 302,326 triangles are about 91% fewer. Both meshes have three
components with identical Euler characteristic and opposite-paired edges.
The total volume changes by about 0.011%. All 11,445 sampled native bone
vertices in the window remain inside, including both hip bones, both femora,
the sacrum and L3. The same transverse rows used for the source audit still
contain the arm/trunk and thigh openings. No anatomical component was added or removed.

## Matched views

Same original footprint, 35 cm wide × 43 cm high at 110 cm SID, same seating
shift (at least 8 mm of skin clearance) and same native bone arrays. Each pair uses the
same rigid pose and translation for the optical display and mesh projector.
A separate winding audit measures front/back intersections and summed
tissue depth on the original detector pixel centres. A disappearing
grazing endpoint is not treated as closed air: only overlapping new tissue
inside the reference interval counts as filling the opening.

| Rotation | 95th-percentile tissue depth error | Changed silhouette pixels | Bridged reference air gaps |
| --- | ---: | ---: | ---: |
| 0° | 0.131 mm | 12 / 148,819 | 0 / 3,353 |
| 18° | 0.156 mm | 14 / 139,117 | 0 / 4,606 |
| -18° | 0.138 mm | 11 / 139,666 | 0 / 4,602 |
| 35° | 0.187 mm | 54 / 134,539 | 0 / 7,452 |
| -35° | 0.152 mm | 20 / 134,397 | 0 / 7,436 |

Both measured arm/trunk gaps remain above 30 mm and the measured medial
thigh gap stays 16.86 mm. The opaque projection edges change in at most 54
detector pixels. The maximum reported sum-of-depth error is 5.911 mm;
2 unpaired numerical rays across the five poses are disclosed and
excluded from the independent interval audit. No tested gap of at least 10 mm
was bridged. The maximum actual projector line-integral change is
0.03857, with mean change no greater than 0.000368 per pose. Bone-only line integrals
are byte-identical at every angle.

The model still uses approximate uniform soft-tissue attenuation. This does
not qualify pelvis image contrast, true contact, hip articulation,
full-body airways, or physical-phone frame rate. No assets or routes were
published and no readiness tier was changed. The comparison also reveals
a finer but distracting optical speckle on the compact mesh; the geometry
result is not a polish or smooth-skin sign-off.

## Reproduce

Run the native pelvis commands in the [connectivity audit](native-skin-connectivity-review.md)
and add `--compact` after the output prefix. The review writes matched optical
and actual simulated radiograph samples at 0° and +35°, and JSON measurements
for all five poses. The raw anatomy and derived meshes stay local.
