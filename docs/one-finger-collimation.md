# Drag the collimation field with one finger

In Radiography, open the tube's-eye view. The jaws still start closed.
Pull a left/right or top/bottom grip to open that pair of shutters. The
bottom-right corner opens both pairs in one drag. The centre cross moves
the field and leaves its width and height alone. Once a pair is open,
dragging one edge keeps the opposite edge fixed. Pull inward to close.
There are no arrow buttons. Pinch and keyboard-accessible numeric
controls remain optional alternatives.

The grips have 44 CSS pixel hit areas. When the aperture is too small
for separate targets on its actual edges, the grips sit out from the
centre until the edges reach them. Initial opening of a closed pair
and two-finger stretches stay symmetric about the selected centre.
Single-edge drags of an open pair use the same detector dimensions and
preview scale but move only the chosen edge. The decorative light state stays
independent of the field and of whether an exposure is allowed. An
exposure is blocked until both pairs are open.

The existing chest/elbow browser gate now includes a real single CDP
touch point on mobile Chromium. It checks width-only and height-only
opening from zero, centre movement without resize, closing one axis
without moving the other, then opening both from zero with the corner.
The same tests exercise mouse input in the desktop path. Two-finger
opening and closing, reduced motion and source-registered chest
exposure remain checked.

## PA chest lower-edge rehearsal

In the 350 × 430 mm registered PA model, start with the full field and
pull the lower edge about 87 mm up. The earlier paired drag moved the
top down by roughly the same distance and excluded both apices. The
independent drag keeps the upper edge at row zero and ends near row 343,
with both projected lung bounds retained. The exposure stops where
the preview stopped. With the separate PA field-guide draft present,
a further lower-edge pull warns that the bases are outside the field
while the apices remain in it. This is a geometry test for this simulator,
not a clinical prescription or a change to the diaphragm or lung shape.

For a different question, compare the same patient's inspiratory and
expiratory examples in [Cambridge, figures 1.2 and 1.3](https://assets.cambridge.org/97805217/35636/excerpt/9780521735636_excerpt.pdf#page=3).
The simulator keeps anatomy fixed during this collimation test. Neither
the edge movement nor the source-bounds warning simulates respiration.
