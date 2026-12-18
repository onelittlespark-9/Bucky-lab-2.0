# Registered MakeHuman thigh contour
The app fits the MakeHuman left thigh and knee contour to the existing Femur
atlas. This is not RadRegistry's adapted mesh or a new CT. The generator
selects only the body faces, takes left-leg sections from just below the knee
to the separately modelled upper thigh, and aligns each section to the
registered outer shape. It maps the circular samples onto the existing closed
surface; it does not move bones, connective structures, or muscles. The hip
and lower crop ends retain the existing mesh and blend into the fitted area.
There is no new articulated joint or clinical comparison.

Original [MakeHuman base.obj](https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data/3dobjs/base.obj),
Data Collection AB, Joel Palmius and Jonas Hauquier, [CC0](https://www.makehumancommunity.org/about/license.html).
SHA-256: `8e761e6624b8f54536409135d1636da63b32486a90d4897f84e121d144f6fb4c`.
No MakeHuman program logic or proprietary fitted model is shipped. The regional
geometry retains its [DVC / Z-Anatomy / BodyParts3D acknowledgements and licences](https://github.com/lucgrn3/anatomy-models).
The fit aligns to the existing shared anatomy; its adaptation is provided under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

The identical closed surface enters the room, tube’s-eye and attenuation
paths, with the same rotation and finite equipment seating. Translucency
changes display only. The neutral knee-end seating remains the same as the
finite-support change alone. The narrow AP capture fixture still rejects
369 mm at row 399 and permits 370 mm; this is a simulator regression, not
clinical guidance.

## Reproduce
After generating the standard browser anatomy assets:
```sh
FEMUR_EXPORT_UNFITTED=/tmp/old-femur-shell.bin FEMUR_EXPORT_FITTED=/tmp/fitted-femur-shell.bin \
  node --import tsx scripts/validate-femur-fields.ts
python scripts/fit-femur-makehuman.py base.obj /tmp/old-femur-shell.bin src/core/femur-fit-profiles.ts
```
The generator needs NumPy and SciPy only and is not a deployment dependency.
The review checks the unchanged internal geometry, 45,090 pre-existing bone
vertex records, previously enclosed tissue, closed topology, six silhouette
angles, 150 equipment-support poses, and actual ray and capture behaviour.
A strict nonadjacent crossing screen on both neutral exterior meshes found
zero crossings. It does not rule out coplanar contacts or qualify new motion.
