# Position Fix: DP foot beam angle versus moving the foot

Find the ninth exercise in Learning → Position Fix. The learner tries a
correction against a live simulated image before choosing to show the worked
comparison. The reveal marks the registered third-metatarsal base estimate on
each acquired frame. No mark is shown outside captured detector samples or
over a stale live image. The source and the table-supported pose use the same
regional foot mesh and projection code as Radiography. The exercise does not
change Radiography, its presets, or its acquisition.

## Reproducible comparison

Left DP foot pack, 240 × 300 mm detector, 220 × 260 mm fixed centred field,
110 cm SID, 57 kVp / 2 mAs, grid off, noise disabled. Marker rows are in detector
millimetres from the top, not patient measurements.

| Trial | Beam angle | Along-foot translation | Projected marker row |
|---|---:|---:|---:|
| Starting image | 0° | 0 mm | 159.570 |
| Worked image | 10° towards heel | 0 mm | 169.078 |
| Move foot instead | 0° | 9 mm towards heel | 169.012 |
| Angle the other way | 10° towards toes | 0 mm | 150.063 |

Starting and worked poses and masks are exactly identical. The translated
marker matches the worked row to within 0.15 mm, but more than 1,000
primary log-attenuation samples still differ by more than 0.5. Starting
and worked displayed intensity differs by at least 8 grey levels in 17,162
detector samples. In rows 130–194, the toe-ward trial exceeds the worked
trial by 3,821 paths with line integral greater than 11. These are witnesses
for angle-dependent projection, not joint-space measurements.

The [British Orthopaedic Foot & Ankle Society positioning reference](https://www.bofas.org.uk/hyperbook/radiology/1-radiographic-views)
describes a heel-directed beam and a third-metatarsal-base landmark. The
exercise is specific to the model; opening a joint space or changing the
appearance alone is not a clinical acceptance or repeat rule. The training
field is fixed to isolate the mechanism, not to teach a clinical field size.
