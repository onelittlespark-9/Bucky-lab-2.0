# Female Visible Human elbow: first articular-profile traces

Courtesy of the U.S. National Library of Medicine. This review uses
the [original female optical plates](https://data.lhncbc.nlm.nih.gov/public/Visible-Human/Female-Images/PNG_format/index.html),
not the broken male stack, a CT donor or a generated patient. The full
183-plate digest must match the [qualified exterior](vhf-elbow-envelope-review.md)
before the pilot measurements run. No original image is checked in.

## What the pilot establishes

Manual inspection above, through and below each transition found a
distal-humeral profile alongside candidate proximal ulna and radial
head profiles. The humeral profile is traced from the larger proximal
shape; the upper profile follows the candidate olecranon into the
ulnar shaft; the rounder lower profile follows the candidate radial head
into the neck. Follow the sequence instead of assigning each pale island
to a new bone. Several intervening islands and thin margins remain
unassigned. These are pilot source labels, not expert-adjudicated full
segmentation. Left and right below mean **raster side** only.

At two levels per arm, three conservative interior outlines were drawn
in native pixels on the middle (b) plate. Independently loaded a and c
plates test local gradient coherence on a band around each outline.
This is a check that the same source structure persists across real
adjacent sections; the a/c profiles were not independently annotated.
No mirrored source, interpolation or intensity-to-tissue classification
was used.

| Raster side and anchor | Lowest adjacent correlation across three profiles | Nearest traced humerus–ulna cores |
| --- | ---: | ---: |
| Left 1544b | 0.9345 | 9.487 px |
| Left 1548b | 0.9045 | 13.342 px |
| Right 1528b | 0.9291 | 13.000 px |
| Right 1532b | 0.8936 | 15.811 px |

All 24 adjacent patch matches were within one native pixel per axis.
All 12 interior polygons were inside their already-qualified arm
foreground, with no overlap between the three named traces on each
anchor. The native indices for these visually comparable profiles are
different on the two sides; this is not a calibrated asymmetry or a
mechanical measurement. The distances describe inset outlines, **not
bone-surface clearances, cartilage thickness or joint spaces**. In
particular, the smaller selected radial core at 1544b leaves out a
second bright profile rather than bridging uncertain material.

## Reproduce and keep the integration gate closed

Run `python scripts/research/screen-vhf-elbow-articular-cores.py /path/to/plates`
against the original archive PNGs, with NumPy, SciPy and Pillow. The
[manual coordinates](evidence/vhf-elbow-pilot-traces.json) and
[numeric receipt](evidence/vhf-elbow-pilot-receipt.json) cover only the
four listed planes. With no path the script checks rejection of
overlap and unrelated neighbour texture and detection of a known
integer shift.

Next qualify complete opposing surfaces (including ambiguities at the
cartilage boundary), independently cross-check identity and
connectivity in orthogonal views, and quantify gaps and intersection
under candidate motion. A static cryosection is not a motion study.
[In-vivo flexion evidence](https://pmc.ncbi.nlm.nih.gov/articles/PMC8848841/)
tracks instantaneous axes at different angles; [forearm-rotation
evidence](https://pubmed.ncbi.nlm.nih.gov/26422527/) distinguishes all
three contact pairs. Neither provides the transform of this specimen.
The room, tube's-eye image and attenuation must ultimately share the
same verified anatomy and pose. This pilot changes none of them.
