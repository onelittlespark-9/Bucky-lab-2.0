# PA chest field check

The default DVC + BodyParts3D PA erect chest exposes from the same posed
mesh used in the room. The optional area-of-interest guide now projects the
named left and right lung surfaces into detector millimetres, using the
current patient position, rotation, source-to-image distance and tube angle.
The dashed outline includes an 8 mm teaching margin. This is a simulator
margin, not a clinical collimation threshold. AP, lateral and alternate chest
sources keep their existing behaviour.

The check separates off-receptor anatomy (reposition) from anatomy excluded
by the field (check centring and the appropriate edge). It flags whether the
projected apex, base, or side is excluded on each lung and reports the distance
from the lowest projected point to the lower captured edge only when both
lungs fit. This is not a landmark detector: the base warning asks the learner
to check the costophrenic angle visually. The check appears with assistance or
after the learner submits an independent manual review. It never opens the
jaws, changes the rays, crops an image, or counts as a clinical pass.

On the default mesh at 180 cm SID, the full 350 × 430 mm field extends 93.5 mm
below the lowest projected lung point. With a 315 × 315 mm test field centred
30 mm higher it extends 6.5 mm, with both lung bounds retained and slightly
less than the simulator margin. Those settings verify this particular model;
they are not a clinical technique prescription. Inspiration and diaphragm
movement remain unmodelled.
