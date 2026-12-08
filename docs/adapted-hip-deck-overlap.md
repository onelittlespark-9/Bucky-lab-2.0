# Adapted horizontal-beam hip: trolley deck in the detector view

The positioning workspace already checked whether the modelled deck
or opposite femur intersected the central ray. That missed the case
where the central ray cleared the deck while lower detector sightlines
still crossed it. A new amber overlay projects the actual trolley
deck onto the detector from the same focal spot. Every 1 mm cell is
sampled at its centre along a finite segment from source to receptor.
The readout and overlay use the same mask. The overlay can be hidden
without changing the patient preview or the calculation.

In the centred example, the central ray clears the deck, but
1,684 of 72,000 sampled sightlines hit it (2.3%, on the lower edge),
on both left and right setups. Lowering only the model deck to 650 mm
changes the sampled count to zero without moving the source or receptor.
Raising the deck can mask more of the detector even when the central ray
has passed below the deck. A central ray that misses the receptor disables
both the central path and deck map.

Validation: the exact sample mask agrees cell for cell with independent
Three.js ray/box intersections on both sides, including translated or
angled equipment. Phone and desktop Chromium verified the preview,
overlay toggle, changes with height and the adjacent AP acquisition
route. No image, positioning-only classification, anatomy, exposure
or practice-credit state changes. The map is not the collimated beam,
does not calculate attenuation, and does not check the opposite lower
leg, soft tissues, unmodelled equipment or full-field opposite femur.
The centred geometry is an example, not a clinical setup.
