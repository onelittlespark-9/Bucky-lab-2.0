# Reducing speckle on the compact native skin

This is a private comparison of the [compact pelvis research mesh](native-skin-pelvis-compaction.md).
The app does not load this candidate. Its clinical contrast and joint
motion remain unqualified, and AP pelvis remains positioning-only.

Unpredictably sized triangles cause the default compact-mesh normal
estimate to change abruptly across otherwise flat skin. Reuse normals from
the original 1.5 mm reconstructed anatomy instead. A candidate vertex
must match an exact original vertex; there is no nearest-point fallback
that can cross to a neighbouring thigh or arm. Seven connected smoothing
passes on the dense mesh reject neighbouring normal directions below a
0.78 dot product. This works on optical normals, not pixels, and does not
move landmarks, move vertices, change radiograph calculations or close air
gaps. The existing unmodified workspace still uses its normal two-pass path
and never loads this asset.

At all five poses, the two compact versions use the exact same anatomy,
receptor, kVp, mAs, patient support shift and field. They have identical
tube-eye alpha, per-pixel depth, detector masks, detector line integrals,
and rendered X-ray bytes. The browser fixture feeds the same posed normals
to the actual 3D room and tube-eye renderer.

| Rotation | Matched pixels | Finer variation before → after | Error from dense reference before → after |
| --- | ---: | ---: | ---: |
| 0° | 134,386 | 4.5 → 3.625 | 10 → 9 |
| 18° | 122,280 | 4.375 → 2.875 | 10 → 7 |
| -18° | 122,818 | 5.625 → 4.75 | 12 → 11 |
| 35° | 106,114 | 5 → 3.375 | 13 → 9 |
| -35° | 106,449 | 6.125 → 4.5 | 14 → 12 |

The statistic is the 95th percentile of absolute red-channel difference
from neighbouring pixels in matched low-slope skin, on a 0–255 scale.
Samples near a detector edge, a surface depth discontinuity or an
unmatched silhouette are omitted. It measures local grain, not anatomical
correctness. There is still some small-scale variation. Dense normals
are preprocessing inputs only; the browser receives the compact geometry
and corresponding compact normals. This preview does not establish
real-time performance on a physical phone. In Chromium at 390 px and
1280 px viewports, both renderers changed shading, preserved their visible
skin masks and returned to bit-identical baseline frames when the toggle
was reversed at 0°, +18° and +35°. Browser automation measured the entire
click and two-render turnaround at roughly 320–410 ms on this test host;
that is not a render time or a phone benchmark.

## Reproduce without publishing

Follow the [native mask setup](native-skin-connectivity-review.md). Then
use the local dev fixture rather than putting a mesh in `public/`:

```sh
NATIVE_REVIEW_FIXTURES=scripts/native-skin-review/data \
node --max-old-space-size=5000 --import tsx scripts/review-native-skin-pelvis.ts \
  "$src" "$out/1.5-0.283-1513cap" "$out/shading" --shading

node scripts/validate-native-skin-browser.mjs
```

Both the browser fixture binaries and dependency-generated imaging files
stay local. The research page is a development entry only and is not
emitted in the production bundle.
