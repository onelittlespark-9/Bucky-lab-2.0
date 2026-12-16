# Hand and wrist: source-anchored positioning tilt

The Hand PA/oblique and Wrist PA/lateral exams used the midpoint between
the radial and ulnar styloids as the centre of rotation for every carpal
and finger bone. At −35° the atlas had 358 sampled forearm/carpal
intersections; at +60° it had 809, plus wrist bones emerging through
the simulated skin. These are repeated vertex/triangle-centre sample
counts, not numbers of bones or penetration depth.

The model retains the source transverse axis. Its centre is moved
8.66 mm along the source hand's own long axis, to the level of the
scaphoid and lunate centres. This does not alter the neutral pose, the
source bones, the skin mesh in its rest frame, the beam, or the field.
The same transformed anatomy feeds the room, tube's-eye view and
exposure. The PA and oblique hand retain the tabletop correction from
draft #89.

The tilt control stops at the range checked here, −35° to +20°.
For each integer angle in each asset, the geometry gate samples both
ways between the radius/ulna and all eight carpal bones, with no
sampled overlap. At each angle at least one radius–scaphoid vertex
pair remains within 1.5 mm, guarding against solving the collision by
pulling the carpus away. Repeated bone-vertex checks at 5° intervals in
PA and at the ends of travel in the companion view found no bone
outside the skin. Actual matched primary ray images change while
their field masks remain equal. This is a sampled geometry check,
not proof of clinical joint spaces or absence of sub-sample collision.

These are simulator angles, not normal limits or clinical positioning
instructions. The carpals still tilt as a single group, so the model
cannot teach their individual motion or extreme wrist angles. For
comparison, [in-vivo observations of different scaphoid, lunate and
capitate motion](https://pubmed.ncbi.nlm.nih.gov/11040301/) explain why
one rigid hinge cannot represent the whole wrist. No new mesh or
independent CT volume was added. The anatomy packs retain their
existing source credits.
