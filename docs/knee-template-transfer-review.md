# Knee template transfer: offline rejection

Baseline: production build 370, revision
`da2df9680e18580f20436b5fb57fdeab5afb0aaa`. Reuses only the normalized polar
shape from the already credited [MakeHuman femur fit](femur-fitted-skin.md).
The Knee exam has its own registered pack and an existing shared flexion map.
The test anchors the donor knee section to the native hinge, fits it to the local
per-row envelope width/depth, and blends out over 85 mm either side. It leaves
every internal vertex and the existing joint transforms unchanged. No source
model, runtime, or release workflow changes.

Run `node --import tsx scripts/review-knee-template-transfer.ts` after generating
browser anatomy. The exact knee pack and registration are hash-pinned in the
script. The screen checks 83,366 vertex records (not unique vertices) in the
joint band against the posed shell with a parity ray, at seven flexion settings.

| Candidate | Neutral outline roughness (six angles) | First newly uncovered tissue among sampled poses | At 110° |
| --- | --- | --- | --- |
| 35% blend | 18–24% less | 5 soft-tissue records at 60° | 25 previously enclosed bone records lost |
| 65% blend | 30–62% less | 5 soft-tissue records at 60° | 27 previously enclosed bone records lost |
| 65% outward-only blend | Mixed; worse at 30° | 16 soft-tissue records at 90° | 5 soft-tissue records lost |

The baseline already had 36 bone records outside at 110°. These results are
not biomechanical thresholds, nor proof between samples or of self-intersection
absence. The strongest variant changed 17,920 primary line-integral cells in AP
neutral and 16,552 in lateral 25° at fixed field and technique, without changing
the sampled field mask or needing extra finite table lift. This is a physical
surface change and cannot be treated as a harmless display tweak.

All three candidates are rejected. Next, first recover enclosure in the existing
high-flexion model and test a coupled knee-specific deformation with independent
containment and fold checks. Do not enable an angle-dependent visual shell that
differs from the X-ray surface. Baseline typecheck, knee-envelope checks, and the
216-pose knee-table regression also pass; they do not cover every vertex or pose.
