# Ankle calf surface review

AP, mortise and lateral ankle showed repetitive ridges in the visible calf.
They came from the geometry of the voxelised union of registered muscles,
not just the renderer. The shared source-space envelope now blends into the
existing three-pass joint filter from 46 to 80 mm superior to the hinge.
The lighter filter remains in place at the ankle and foot. A stronger filter
looked smoother but opened a visible tunnel in the flexed lateral calf, so it
was rejected.

The licensed regional source pack and joint transforms are unchanged. The one
closed envelope changes from 72,348 to 70,968 triangles; 30,846 entire distal
triangles are byte-identical. Room, tube's-eye and attenuation receive the same
posed surface. This is not a skin scan and introduces no CT to Radiography.

| Projection | Contour roughness before → after | Max individual edge movement | Primary rays changed |
|---|---:|---:|---:|
| AP | 0.071 → 0.040 mm | 1.71 mm | 1,666 |
| Mortise | 0.066 → 0.038 mm | 1.43 mm | 1,674 |
| Lateral | 0.096 → 0.038 mm | 1.86 mm | 1,834 |

Contour roughness is the RMS second difference of the two orthographic edge
positions in 1 mm slices 57–133 mm above the hinge, not a clinical metric.
The matched primary rays were traced at 20° model flexion, with each projection's
fixed technique and identical centered 170 × 230 mm field/mask, at threshold
0.005 line-integral units. They are measured changes in the rendered exposure,
not evidence of diagnostic image quality.

This branch includes the [ankle contact work](ankle-table-contact-review.md).
The recalculated housing gaps for its three deliberately displaced examples
are AP −1.822 → +0.250 mm, mortise −0.548 → +0.250 mm, and lateral
+1.614 → +1.614 mm. The lateral pose now clears without a translation. The
solver still checks both pieces of equipment and only shifts when needed.
The 900-pose support sweep samples all three projections; all three neutral
poses need no correction. The 18-pose envelope gate protects near-joint bone
containment and the neutral envelope contains all sampled near-joint bone points.

The browser test checks closed jaws, no visible through-hole at 20° flexion
in all three projections, then opens the field and takes an actual exposure at
390px touch and 1280px desktop widths. Its optional screenshots capture neutral,
flexed room and exposure frames. The shape at the proximal crop, texture of the
foot and ankle itself, extreme-pose bone containment and fine bony detail still
need work. No projection changes qualification tier.
