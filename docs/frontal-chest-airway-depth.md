# PA/AP chest: use the registered airway depth

The default chest traced the same patient, but its material budget assumed the
trachea and main bronchi replaced lung first whenever the two overlapped on the
2D detector. On actual pinned PA anatomy at sample (197,148), a 15.01 mm airway
path projected over 48.14 mm of lung despite having **zero shared depth**. The
simulator removed aerated lung rather than denser soft tissue along that ray.

The registered frontal chest now traces closed airway intervals and joins the
existing trachea and main bronchus spans without double-counting overlap. The
step apportions the path between aerated lung and other soft tissue, clipped
to the existing body chord and with the heart excluded from the lung part.
The material budget gives bone and vessels their existing priority; any
excess lung airway is not transferred to unrelated soft tissue. Non-closing
airway rays keep their previous interpretation. No triangle, depth, source
pack, detector mask, scatter configuration or display curve has been changed.
Other sources, lateral chest and non-chest views retain the existing path.

The synthetic geometry check moves a 12 mm airway between two depths while
retaining the same projection over a lung box. The old result is identical
for both placements. The corrected result only treats it as lung air when
the intervals overlap. On the pinned DVC/BodyParts3D anatomy (values rounded):

| View | Pose/field | Primary rays changed by >0.01 | Peak decrease in log attenuation | Peak grayscale difference towards darker |
| --- | --- | ---: | ---: | ---: |
| PA erect | Neutral, full | 1,043 | 0.220 | 15 |
| PA erect | Rotated 12°, shifted and collimated | 899 | 0.219 | 10 |
| AP | Neutral, full | 1,060 | 0.242 | 8 |
| AP | Rotated 12°, shifted and collimated | 1,059 | 0.241 | 6 |

Greyscale measurements disable quantum noise for the pair, but keep the
projection's regular grid setting, scatter and display model. Positioning
previews and the field mask are identical. In the real browser, the airway
difference is local and subtle; contrast adjustment/reset and clinical
laterality are unchanged. The lateral chest and AP shoulder exposures are
byte-identical controls. This corrects how the existing airway geometry
attenuates, not its size, anatomical fidelity, peripheral vascular detail,
cardiac shape, or the unresolved lateral position. It is not clinical
qualification.

Reproduce on prepared assets with
`node --import tsx scripts/validate-frontal-chest-airway.ts`. For paired
browser acquisition use the existing two-build harness:
`CHEST_SCATTER_BASELINE=/path/to/parent/dist node scripts/compare-frontal-chest-scatter.mjs`.
