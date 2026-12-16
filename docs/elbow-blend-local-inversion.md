# Elbow flexion: local inversion begins before surface crossing

Offline follow-up to [#112](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/112). This checks the **unchanged** production elbow transform on the pinned registered pack and a bounded alternative. It does not change an exercise, anatomical asset, permitted bend, or optical or acquired image. The separate native bone-contact findings are still unresolved.

The production material mapping rotates about the epicondylar axis with a smoothstep angle over a 110 mm longitudinal transition. For the native hinge-axis unit vector **a**, relative point **r**, and signed angle `theta(y)`, its Jacobian determinant is `1 + theta'(y) * (a × r).y`. The final detector coordinate conversion is a proper rotation and uniform 1,000× unit conversion; remove that factor from the derivative. Independent central differences against the repository's actual mapped points (and the trial itself) agreed within 1.1e-9 over the sampled checks. Neutral and sampled rigid bone transforms have determinant 1, as expected.

Sampled 49,258 distinct skin and 74,076 muscle surface points (triangle vertices, edge midpoints and centroids). A negative determinant indicates local reversal of the **continuous material map**, not necessarily a crossing of the output's discretely transformed triangles at the same angle. The tested alternative uses a flatter slope with eased endpoints in the same 110 mm band, maps both skin and muscle with the same rule, and leaves 98,386 rigid-region samples and the bone path unchanged. Neutral output shell coordinates were byte-identical to production.

| Flexion | Negative skin samples, old → trial | Negative muscle samples, old → trial | Strict skin crossings, old → trial |
| --- | ---: | ---: | ---: |
| 80° | 0 → 0 | 0 → 0 | 0 → 0 |
| 90° | 11 → 3 | 0 → 0 | 0 → 0 |
| 93° | 48 → 7 | 0 → 0 | 0 → 0 |
| 94° | 63 → 9 | 0 → 0 | 32 → 0 |
| 95° | 73 → 11 | 0 → 0 | 52 → 20 |
| 100° | 152 → 63 | 0 → 0 | 128 → 102 |
| 115° | 424 → 282 | 26 → 8 | 279 → 273 |
| 130° | 799 → 591 | 171 → 101 | 380 → 386 |

At 90°, minimum sampled skin determinant is −0.00985 in production and −0.00928 in the trial. The disappearance of strict mesh crossings at 94° alone would be a false pass: the trial still reverses skin locally at 90°, crosses at 95°, and has more crossing pairs at 130°. Reject this as a treatment. The 90° result rules out assuming that the current material map is locally valid just because the mesh intersection screen is clear. It does NOT establish that the inversions alone cause the visible notches, prove continuous clearance at 80°, demonstrate internal attachments/contact, or qualify any clinical angle. Use both differential and discrete crossing gates, with the same pose for skin and rays.

For reproduction, supply the exact elbow pack pinned by the script and run with repo Node dependencies and SciPy/NumPy installed:

```sh
node --import tsx scripts/review-elbow-blend.ts elbow-left.bin /tmp/elbow-blend
python scripts/compare-elbow-blend-crossings.py /tmp/elbow-blend
```
