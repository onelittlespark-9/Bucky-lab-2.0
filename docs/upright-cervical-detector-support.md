# Upright lateral cervical: detector clearance

The registered s1397 neck source used a generic central support band in
the upright lateral view. That band left the visible same-source exterior
about 101.0 mm behind the detector face in the neutral pose. The detector-to-
source integration then discarded part of the source lying behind the plate.
An actual matched exposure changed when the missing ray paths were restored;
this was not only a room drawing error.

The upright lateral cervical route now uses the physical housing, its backing
and its stand. It brings the registered source, regional skin, bones and wider
same-source exterior forward by **one rigid depth translation**. It also
bounds the trilinear density support so no sampled attenuating voxel can lie
behind the acquisition plane. At neutral the optical surface is 4.5 mm in
front of the housing and the conservative density bound is 1 mm in front.
Those distances describe the software model, not patient positioning advice.

| Matched pose, 180 cm SID, 220 × 270 mm field | Old exterior gap | New exterior gap | Depth correction | Changed primary rays (Δ > 0.25) |
| --- | ---: | ---: | ---: | ---: |
| Neutral | −101.0 mm | +4.5 mm | +105.5 mm | 46,371 |
| Rotation +18°, x +42 mm, y +64 mm | −111.2 mm | +6.9 mm | +118.1 mm | 49,570 |

The automated source check covers 46 reachable poses, including translations
and obliquities, and checks the support again after a second application to
rule out drift. The ray inverse, yaw, centring, source values and detector
aperture remain consistent with the moved model. The browser check uses the
actual room, tube’s-eye and exposures, including repeat and reposition.
Unchanged AP and positioning-only odontoid views are the adjacent controls.

The available neck source retains the scan's fixed head and shoulder posture,
and the underlying radiograph still needs contrast and landmark review. This
change does not establish that C7–T1 is adequately displayed, does not
implement an open mouth or add a swimmer’s projection, and does not change
clinical qualification. The independent anatomical adequacy criterion remains
the cervicothoracic junction, as in the [University Hospitals Birmingham radiography protocols](https://www.uhb.nhs.uk/media/b3sgnubk/gp-referral-imaging-plain-image-primary-care.pdf#page=10).
