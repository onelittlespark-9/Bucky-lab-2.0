# Whole-body skin and compatible source anatomy: initial audit

Status: candidate, not loaded by the app. A smoother renderer can
reduce visible grain but cannot restore the missing shape or pose.
Do not substitute a pretty shell for the body used for acquisition.

## Source and reproducibility

The [BodyParts3D 4.0 download](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html)
lists the original atlas files and element mapping. The [archive's licence](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html)
and [November 2026 notice](https://dbarchive.biosciencedbc.jp/update_histories/180)
specify CC BY 4.0 for data acquired from that archive. Keep the original
BodyParts3D credit and record changes in any distributed derivative.
This does not change the licence of Z-Anatomy or any existing
RadRegistry-credited derivative.

`isa_element_parts.txt` identifies skin as FMA7163 / FJ2810.
The original online `isa_BP3D_4.0_obj_99.zip` supports byte-range
downloads; read its ZIP directory and fetch the six identified ZIP
members without downloading every structure. Data checked via ZIP CRC.
Skin OBJ SHA-256:
`21406d8210a3e1e6127f1bcfb97d6ebdfa16cb831c1e04de1b04e0aa7efa1148`.

| Atlas structure | Original member |
| --- | --- |
| Skin | FJ2810 |
| Left humerus, radius, ulna | FJ3262, FJ3277, FJ3286 |
| Left femur, tibia | FJ3259, FJ3282 |

## Why the original skin cannot simply replace a Bucky Lab mesh

The mesh spans 1,719.47 mm vertically. It has 203,382 triangles, a
single connected component and zero boundary edges after welding exact
position duplicates. But it models *two sides of a thin skin layer*,
not the solid silhouette needed for tissue attenuation. A midline ray
near the upper torso crosses four surfaces: about 4.2 mm of skin
versus a 216.3 mm span between the outer crossings. Inserting it as
the sole tissue envelope would make most of the body interior empty.
Blindly filling first-to-last crossings would join limbs, digits or
other legitimately separated structures.

One global fit of five matching limb-bone bounding-box centres from
the original atlas and the current Z-Anatomy-derived runtime frame
gave 9.64 mm RMS. With one bone withheld at a time, its error reached
37.87 mm. These are screening landmarks, not surface registration,
and they are enough to reject blindly attaching this shell to the
existing posed bones.

## Next acceptance test

Use original skin **and same-version internal source anatomy** in
a local proof. Recover exterior-connected air and a properly bounded
solid; preserve naturally separate limbs and digits and explicit
air spaces. Quantify label coverage, bone containment, contour and
topology before selecting a small pose (head/neck or a rigid limb) for
same-transform testing. Compare actual acquired rays and geometry
on every test view. Keep this candidate out of default routing until
the skin and internals share joint deformation and detector contact.
Render a continuous body only from registered context; do not use
an independent skin overlay or resurrect an unrelated CT patient.

[Offline follow-up](https://github.com/onelittlespark-9/Bucky-lab-2.0/blob/ec5ee0899ed6a3c4039d94dd1535ea729460d196/docs/native-skin-femur-proof.md): direct triangle-aware flood at two grid spacings leaves the whole internal space exterior-connected. A bounded femur slab recovers bulk tissue with no invented bone-fit transform, but carries artificial caps and is not a whole-body solution. Locate the full-body access path, preserve real openings, and qualify surface reduction and articulation before selecting a runtime source.

[Connectivity and pelvic window proof](https://github.com/onelittlespark-9/Bucky-lab-2.0/blob/23ba60ca3f0c6c686b6f659782641769fa355d02/docs/native-skin-connectivity-review.md): three grids isolate the lower-face connection from the exterior to otherwise enclosed body tissue. A bounded lower model retains both arm-to-torso gaps and the thigh gap; the pelvic window uses the same native bones and surface for optics and X-ray, but excludes head/airway treatment and is too heavy for the app. Do not seal natural openings or advance readiness based on this proof.
