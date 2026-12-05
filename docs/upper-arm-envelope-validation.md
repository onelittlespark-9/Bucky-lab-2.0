# Shoulder and humerus: shared exterior and attenuation

Baseline: anatomy draft `fa23e520`. Matched phone captures reproduced visible
stepped skin, pale internal fragments and a ragged, thin forearm in the 3D room.
The shoulder pack had two detached skin islands and 228 non-manifold edges;
the humerus pack had two islands and 216 non-manifold edges. In these packs a
box-only connective selector also admitted unrepresented rib cartilage and,
in Humerus, tissue registered to the pelvis and distal wrist.

The revised pack filters connective structures by the pinned atlas's existing
bone adjacency, excludes wrist-crossing structures from Humerus, and retains
the packed glenohumeral and (for Humerus) elbow capsules. It adds ten native
forearm muscle meshes in Humerus. The packed bone records are unchanged,
verified by the repository test. Neither projection imports a new anatomical
source or changes the technique, detector or field geometry. The same
interpolated skin contributes attenuation and is displayed on the same pose.
Connective layers retained in the pack still attenuate, but do not spawn
independent skin; the opaque positioning display shows the exterior only.
The optional internal-learning display is unaffected in scope.

Checks: one closed outward-facing shell per region (207,392 Shoulder triangles
and 211,132 Humerus triangles); no non-manifold edges; 1,863/1,863 and
2,488/2,488 sampled native bone points enclosed. In three Humerus sections
the forearm fibres add measurable tissue thickness, while tested rays between
arm and trunk still pass through air. For Shoulder AP and Humerus AP/lateral,
moving the visible patient changes the actual exposure on the same field.
Repeat with `node --import tsx scripts/validate-upper-arm-envelope.ts` and
capture `shoulder-ap humerus-ap humerus-lateral forearm-ap`. The forearm control
was byte-identical in the room, tube's-eye and simulated radiograph.

Limitations: this is a partial, rigid atlas and the torso and wrist still
end at the source crop. The lateral humerus is a rigid regional rotation,
not a qualified bent-elbow or trauma-lateral setup. These matched images are
functional and geometric evidence, not clinical validation.
