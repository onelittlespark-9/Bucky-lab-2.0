# Ankle table and receptor contact review

The registered ankle envelope can reach behind the face of the detector
housing near the limits of the simulator's flexion, rotation and translation
controls. The original support plane sampled only the central source band,
rather than the finite equipment footprint at the positioned ankle.

Use the existing finite detector/table support solver after posing. It clips
complete triangles to both equipment footprints, then applies only the positive
depth translation needed for a 0.25 mm numerical clearance. Room, tube's-eye,
centering and attenuation use that one resolved pose. The correction does not
recenter the ankle, open the field, reshape the skin, or shift the pose when
equipment clearance is already sufficient.

| Projection | Model flexion / rotation | Detector x / y offset | Housing gap before | After |
| --- | --- | --- | ---: | ---: |
| AP | −35° / −45° | 0 / −100 mm | −1.613 mm | +0.250 mm |
| Mortise | −35° / −45° | 0 / −100 mm | −0.868 mm | +0.250 mm |
| Lateral | −35° / −30° | −100 / −100 mm | −0.286 mm | +0.250 mm |

These are deliberate mispositions, not recommended image set-ups. All three
neutral starting positions retain their original geometry and 8 mm detector gap.
The fixed-field test retains the same collimation mask before/after, but the
primary rays respond to the corrected depth. Both mobile-width touch and desktop
browser tests keep the collimators closed while moving the anatomy, open them
explicitly, expose the corrected pose and check that a fresh attempt resets.
The underlying ankle surface, visible clipping in a deliberately shifted
acquisition, fine radiographic detail and clinical qualification are unchanged.

The measurements above describe the original detector-support milestone.
[The follow-on calf envelope change](ankle-calf-surface-review.md) reports the
updated clearances for the same poses and retains the finite-geometry gate.
