# Reuse AP hip skin normals during positioning

The shared AP hip skin has 212,132 triangles. Before this change both
positioning views rebuilt a welded normal field whenever the pose generated
a new skin buffer. That is unnecessary for this uncropped rigid model:
side selection, translation and table seating do not turn its skin, and
whole-patient yaw rotates the existing normals exactly like the skin.

The AP hip preview now computes the smooth normal field from the registered
rest skin once per loaded mesh and rotates it once per yaw change. The 3D
room and tube's-eye preview share it. The ordinary fallback remains for
cropped, non-contiguous, density-derived or articulated meshes. Simulated
X-ray rays still use the unmodified posed triangles and detector settings.
No new geometry, articulation, skin contour or clinical qualification.

The offline witness compares left/right across five yaw settings per side.
Visible pixel counts and depth buffers agree; at most one grey level differs
per raw colour channel and fewer than 0.01% of the samples differ. On the
development computer, ten warm normal-field preparations collectively took
about 44 ms versus 2,001 ms for ten baseline rebuilds. This measures normal
preparation only, not initial load, total render time or speed on a phone.

The paired Chromium witness uses built versions of both apps at the same
phone/desktop widths. It checks the rotated right hip in translucent and
solid mode in both room and tube's-eye views, then requires byte-identical
nonblank captured X-rays. Run the offline witness with
`node --import tsx scripts/validate-ap-hip-optical-normals.ts`. Run the
paired check with `HIP_OPTICAL_BASELINE` and `HIP_OPTICAL_CANDIDATE` set to
the two built app origins:

```sh
node scripts/validate-ap-hip-optical-browser.mjs
```
