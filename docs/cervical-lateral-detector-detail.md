# Lateral cervical detector detail

This draft follows the [upright detector clearance fix](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/84).
In that corrected position the primary rays already contained structure,
but the legacy detector scatter estimate flattened much of the neck. It
counted scattered photons from thick paths without allowing for attenuation
on the way to the receptor. The draft uses the existing transmitted
single-scatter approximation for the registered upright cervical lateral
only. A scattered contribution can be attenuated before it reaches the
detector; the simulator keeps the same native positioning, ray integrals,
unscattered primary counts, detector aperture and display curve.

Matched neutral exposure: 70 kVp, 12.5 mAs, 180 cm SID, no grid, 220 × 270 mm
field. These are the simulator settings, not patient technique guidance.
At each registered vertebral source box centre, the values below represent
the 90th minus 10th percentile of rendered grey values in the same 21 × 17
pixel sample. Detector sampling noise is disabled for this controlled
comparison. Level boxes identify the sample location rather than segment
the vertebrae in the image.

| Native level | Previous grey variation | Transmitted scatter |
| --- | ---: | ---: |
| C1 | 2 | 28 |
| C2 | 0 | 36 |
| C3 | 0 | 35 |
| C4 | 0 | 15 |
| C5 | 0 | 14 |
| C6 | 0 | 7 |
| C7 | 0 | 21 |

The first scatter-only image was very speckled where few photons reached
the detector. The displayed image now averages only nearby in-field
measured samples with similar expected attenuation when counts are low.
The filter doesn't replace the measured image with its noiseless
expectation, change the recorded count buffer, or touch high-count and
air pixels. Mean absolute grey residual against the matched noiseless
image fell from 10.34 to 2.90 across 32,049 low-count pixels.
In the actual default browser exposure, the C4-area variation was 6/255
before the change and 20/255 with both the scatter and display correction.
These neighbourhood measurements are not certification of image adequacy.

The checks also preserve kVp response, grid transmission, collimation and
the mAs/noise relationship on an identical tissue sample. Matched browser
runs use the actual app exposures at mobile and desktop sizes and require
an unchanged room and tube's-eye canvas, a changed acquisition and higher
local C4 contrast. AP cervical and the open-mouth positioning-only preview
must remain byte-identical. No new anatomy, synthetic vertebral outline,
clinical dose claim, or clinical qualification is introduced. C6 remains
weak, the fixed head/shoulder posture is unchanged, and C7–T1 visibility
still requires separate comparison against a suitable reference.
