# Off-centre multi-material detector transport (offline)

The positioning-only horizontal-beam hip model places the tube in detector-local coordinates. A remote focal spot needs both the correct detector pixel and the physical path through each material on that ray. An image-coordinate correction alone does not fix attenuation; scaling the final log signal after spectral mixing is also incorrect.

Run `node --import tsx scripts/review-finite-material-transport.ts` after dependency installation. The fixture uses a closed outer envelope, bone, two separated organ volumes, muscle and gas. It compares perspective-correct projected triangles and the existing material-path and spectral routines against independent finite source-to-detector slab intersections plus an explicit spectral sum. The 3 mm cortical cap is applied to physical bone thickness before mixing in this fixture only; it is not a calibrated anatomical parameter. Gas replaces residual tissue and does not attenuate in this model.

Each of four source positions tests 6,816 detector sample centres and three spectra (60, 85 and 125 kVp). Table values are maximum absolute log-attenuation errors across all cells and spectra; approximate units are dimensionless.

| Detector-local focal offset (mm) | All four materials crossed | Centred geometry wrongly reused | Projection corrected only | Correction after spectral mixing |
| --- | ---: | ---: | ---: | ---: |
| (0, 0) | 110 | < 1e-12 | < 1e-12 | < 1e-12 |
| (63.2179, 35) | 126 | 5.4296 | 0.04275 | 0.00519 |
| (-63.2179, -35) | 100 | 5.4293 | 0.04206 | 0.00489 |
| (240, -170), stress case | 168 | 7.5197 | 0.40675 | 0.05712 |

With true per-material length upstream of mixing, maximum path error was under 1.3e-12 mm and maximum log error under 2.7e-14 on this synthetic fixture. Those are arithmetic agreement, not real-world accuracy. The finite oracle separately checks exclusion of volumes behind the receptor and source. The projected fixture **rejects** out-of-slab geometry; it does not yet implement general surface clipping there.

This is a standalone engineering check, not an app render or a patient image. It does not validate anatomical overlap, opposite-leg articulation, deformed skin, exposure output, field masking or detector readout. The horizontal-beam hip remains positioning-only. No runtime, production, or readiness change.
