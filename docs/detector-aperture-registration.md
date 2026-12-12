# Detector aperture registration

The room already builds the beam from the continuous field on the receptor
plane. Acquisition traces the centre of each 1 mm detector sample, but
previously accepted or rejected it using the sample's upper-left corner.
An odd-width field or a fractional drag could therefore expose samples
outside the drawn light field and suppress samples inside it.

For a 169 × 175 mm AP elbow field centred 11 mm right and 13 mm up, the
actual baseline browser captured zero-based columns 77–245 and rows 20–194.
The corrected acquisition uses columns 76–244 and rows 19–193. The
number of captured pixels is unchanged in this example; only their
position changes. Near a receptor edge, the number can change with clipping.

Mesh and registered-density acquisition now use the same half-open
pixel-centre bounds. Mesh material-hit collection uses exactly the same
bounds as the final detector mask so newly exposed edge rays retain their
correct material paths. The existing left/top-in, right/bottom-out boundary
convention is stable through the UI's millimetre/percentage conversion. The PA lung coverage guide
uses those same captured cells; with the same 315 mm field its displayed
lower margin changes from 0.7 cm to 0.6 cm.
Integer-edged masks, continuous room geometry, tissue data, pose, source
distance, dose estimates, and clinical display orientation are unchanged.
This is not a fractional-area detector response or a clinical image-quality
qualification.

* The source-level gate checks integer, odd/fractional, clipped, subpixel,
  off-receptor and closed fields against independent centre membership and
  the physical room beam. Retained primary attenuation matches the same
  rays in the full-field control.
* The browser gate exposes AP elbow, AP supine abdomen and PA erect chest
  at 390 px and 1280 px. It measures actual canvas bounds and filled pixel
  count for a shifted and a partly off-receptor field, with closed defaults
  and the chest display orientation preserved. Brightness only separates
  exposed air from the unexposed border in the chest measurement.
