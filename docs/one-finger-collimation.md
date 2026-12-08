# Drag the collimation field with one finger

In Radiography, open the tube's-eye view. The jaws still start closed.
Pull a left/right or top/bottom grip to open that pair of shutters. The
bottom-right corner opens both pairs in one drag. The centre cross moves
the field and leaves its width and height alone. Pull inward to close.
There are no arrow buttons. Pinch and keyboard-accessible numeric
controls remain optional alternatives.

The grips have 44 CSS pixel hit areas. When the aperture is too small
for separate targets on its actual edges, the grips sit out from the
centre until the edges reach them. The jaw control remains symmetric
about the selected centre and uses the same detector dimensions and
preview scale as the former gesture. The decorative light state stays
independent of the field and of whether an exposure is allowed. An
exposure is blocked until both pairs are open.

The existing chest/elbow browser gate now includes a real single CDP
touch point on mobile Chromium. It checks width-only and height-only
opening from zero, centre movement without resize, closing one axis
without moving the other, then opening both from zero with the corner.
The same tests exercise mouse input in the desktop path. Two-finger
opening and closing, reduced motion and source-registered chest
exposure remain checked.
