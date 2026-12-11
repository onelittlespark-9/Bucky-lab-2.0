# AP and lateral elbow: a connected outer surface

The previous envelope was built from softened voxel faces. With the
shipped left-elbow asset it still had 65 edges shared by more than two
triangles, and visible steps near the joint. The elbow now uses the
existing interpolated regional envelope on the same bone and muscle
source and the same nominal padding. It is fitted once and articulated
with the unchanged neutral-to-posed transform. The room, tube’s-eye
and exposure all consume the same posed shell. The source rig and
native bone and muscle records are not resculpted.

The result is one closed, consistently wound surface (42,712
triangles) at the six checked views and poses. The projected
longitudinal silhouette's 95th-percentile one-millimetre second
difference fell from 1.984 to 0.120 mm for AP at 0° and from 6.633
to 1.116 mm for lateral at 90°. Per-pose shell volumes differ from
the old signed volumes by less than 1%. All 32,868 bony vertex records
tested were inside the envelope through the checked 110° pose.
At 130° coverage remains imperfect (old 31,823, new 31,864); this
change does not correct extreme joint deformation. Angle and rotation
controls remain unchanged. At identical collimation, 27,884 AP and
22,743 lateral primary samples changed by more than 0.01 in the
noise-free comparison. That is a shared geometry change, not an
independent radiograph effect or evidence of clinical fidelity.

Run `node --import tsx scripts/validate-elbow-envelope.ts` on generated
anatomy and exercise both views using the built simulator. The atlas
source licence is unchanged. This is a synthetic regional exterior,
not a complete arm model or clinical qualification.
