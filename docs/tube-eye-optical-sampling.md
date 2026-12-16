# Tube’s-eye patient preview: sample resolution versus mesh shape

At 390 CSS pixels (device scale factor 3), the visible elbow canvas is 320 CSS pixels wide, but the previous optical image had only 300 columns for about 960 display pixels. Its stair steps were also visible on desktop, where the same 300 columns stretched to 538 CSS pixels. The adjustable light field stayed registered but the skin edge was visibly coarser than the controls.

Sample the patient and the layers behind it on a bounded 2× optical grid for the main elbow and regional positioning workflows. The room camera, skin vertices, surface normals, collimation coordinates, actual detector size and acquisition pipeline are unchanged. Do not resample the acquired image, skeletal-only view, 3D room, or the separate adapted setup views.

| Tested view | Before (optical) | After (optical) | Actual detector (unchanged) |
| --- | --- | --- | --- |
| Elbow AP | 300 × 240 | 600 × 480 | 300 × 240 |
| PA erect chest | 512 × 640 | 1024 × 1280 | 350 × 430 |
| AP supine abdomen | 350 × 430 | 700 × 860 | 350 × 430 |

A synthetic occlusion test verifies the new samples are depth-tested rather than duplicated: at legacy resolution, 293 edge cells had partial 2× sample coverage at unity scale and 262 in a shifted expanded frame. The simplified silhouettes agree within one per cent. The browser comparison captures the exact parent with `OPTICS_LEGACY=1 OPTICS_EVIDENCE=<dir>`, then runs the same `scripts/validate-tube-eye-browser.mjs` against the draft with `OPTICS_BASELINE=<dir>`. It checks that overlay geometry and acquired PNG bytes match at 390 and 1280 CSS pixels for all three tested views in the same browser engine.

This reduces coarse raster stair steps, not the larger shape irregularities shared by the old and new renders. In particular, some elbow contour notches and interior shading patches remain visibly in both. They cannot be fixed by raising the display resolution. The test does not qualify anatomy, shape, positioning accuracy or realism.
