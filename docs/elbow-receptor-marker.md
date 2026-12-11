# AP and lateral elbow: physical side-marker practice

The existing left-elbow instruction asks you to place a side marker, but
the workspace previously had no control for it. In both elbow views,
choose **Left (L) marker on receptor**, then open the tube’s-eye view
to see its position. The four positions refer to corners on the
receptor as seen from the tube, not sides of the patient. The marker is
off by default, follows the receptor rather than the arm, and returns
to unplaced on a new examination or fresh manual attempt. Repositioning
the same exposure after review retains its placement.

A simple radiopaque letter blocks both incoming primary and scatter
locally before the detector measurement. The model uses a fixed
transmission of 0.006, not a calibrated lead thickness. Only the part
inside the actual exposed aperture is recorded. There is no digital
letter placed over the result, and the marker is excluded from
anatomical thickness and coverage metrics. A rendered marker is not
a validation of projection or diagnostic adequacy. There is no
right-elbow model in this batch and no other projection or Learning
case is changed.

With the fixture field, the AP and lateral L glyphs contain 72
samples. Cropping the top five rows leaves 57; keeping it outside
the field leaves zero, and the complete image is then byte-identical
to the unmarked exposure at the same seed. Noise-free detector
counts outside the exposed stroke are exact. In the browser gate
the positioning glyph stays fixed during arm translation and
disappears as a DOM element after the exposure; the acquired
image contains an actual bright stroke. A fresh manual attempt
restores no marker and closed jaws.

Run `node --import tsx scripts/validate-elbow-marker.ts` on the
generated source, and `node scripts/validate-elbow-marker-browser.mjs`
against the built app. The browser comparison covers both elbow
views in Chromium and WebKit at phone and desktop widths.
