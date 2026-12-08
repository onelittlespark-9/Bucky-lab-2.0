# Female Visible Human optical envelope through the elbow-level block

Courtesy of the U.S. National Library of Medicine. The original
[female optical plate collection](https://data.lhncbc.nlm.nih.gov/public/Visible-Human/Female-Images/PNG_format/index.html)
was screened independently of the male dataset. NLM documents
[nominal 0.33 mm axial optical sections](https://www.nlm.nih.gov/research/visible/getting_data.html).
The a/b/c archive order was checked across every index 1515a–1575c.
This is a relative axial stack, not a DICOM-registered arm frame.

All 183 original 2048×1216 PNGs were accounted for with unique
checksums. Foreground extraction takes a complete connected component
on each image side, not a rectangle cut from the torso. Per-component
closure seals small contrast gaps before enclosed holes are filled.
A second, lower-light colour threshold tests stability. It remains an
external optical foreground, not a segmentation of muscle, fat or bone.

| Side of the source image | Lowest adjacent outline overlap (IoU) | Lowest same-plate alternate-threshold overlap |
| --- | ---: | ---: |
| Image left | 0.98917 | 0.98576 |
| Image right | 0.97958 | 0.98510 |

At the screening resolution, each mask is independent of the other,
has one 3D connected component spanning all 183 plates, and did not hit
the analysis boundary. The two-sample outline closure repaired
threshold dropouts around 1531–1532 without joining arms or generating
interpolated slices. This is not a validation of fine surface
clearance, hand coverage, shoulder-to-arm linkage, material density,
complete articular anatomy or joint motion. Both ends are still cuts
of this limited window.

The [numeric receipt](evidence/vhf-elbow-envelope-1515a-1575c.json)
pins the exact input sequence and both masks by SHA-256. Run
`python scripts/research/screen-vhf-elbow-envelope.py /path/to/plates`
using untouched archive filenames or their numeric a/b/c suffixes.
NumPy, SciPy and Pillow are required. With no path the script checks
archive ordering, bilateral masks and failure on introduced dropout.

Keep the candidate offline. The next requirement is to identify the
humerus, radius and ulna and measure articular contacts on matching
source sections. Do not substitute the unavailable ends of the
male CT meshes or use the optical silhouette as radiographic density.
