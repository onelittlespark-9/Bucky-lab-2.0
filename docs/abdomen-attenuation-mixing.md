# AP abdomen: interpolate attenuation, not material labels

The registered s1397 abdomen formerly interpolated HU from the eight
surrounding source voxels and then assigned an energy-dependent material.
At an abrupt interface the interpolated HU can belong to neither source
tissue. For example, the midpoint between air-equivalent −1000 HU and
mineral-bearing 1000 HU became 0 HU and was treated as purely water.

Keep the same ray geometry, volume, detector settings and per-voxel
conversion, but interpolate the existing linear attenuation coefficients
at each spectral energy before applying Beer–Lambert transmission. That
is a local mixing approximation: [NIST’s additivity rule](https://physics.nist.gov/PhysRefData/XrayMassCoef/chap2.html)
uses mass fractions for mass attenuation; here volume weights apply to
linear attenuation (already multiplied by density). This does not
re-estimate composition or undo the volume averaging already in the
source, and the three-energy spectrum is not clinical calibration.

In a programmed 60 mm half-air/half-mineral boundary test, the
negative log transmission was 1.6333 before, 2.7564 after and 2.7564
by the independent spectral mixture calculation. Uniform water and air
retain their expected results. On the actual AP supine source, matched
73 kVp, 25 mAs, 110 cm, 280 × 430 mm field and grid produced 89,559
primary samples changed by >0.01 and 3,500 display pixels changed by
at least two gray levels with quantum noise off. Peak primary change
was 0.202. At 12° rotation, 15/−18 mm translation and 7° tube tilt,
the corresponding counts were 89,176 and 2,600. Common rays match
exactly after tightening the field. These are boundary and numerical
checks, not proof of psoas, bowel-gas or pubic coverage qualification.

Both positioning views, raw volume, existing scatter model and display
processing are unchanged. Pelvis and spine retain the original
resampling. Run `node --import tsx scripts/validate-abdomen-attenuation-mixing.ts`
on generated assets. The existing `compare-abdomen-scatter.mjs` browser
harness can compare exact builds here as well: abdomen exposure must
change, while pelvis and lumbar AP exposures and all optical frames
must remain pixel-identical.
