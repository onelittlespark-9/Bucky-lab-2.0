# Visible Human: arm-source slice alignment screen

Courtesy of the U.S. National Library of Medicine. The underlying
[Visible Human male PNG archive](https://data.lhncbc.nlm.nih.gov/public/Visible-Human/Male-Images/PNG_format/index.html)
is a research candidate only. The
[Denver aligned data description](https://digitalcommons.du.edu/visiblehuman/2/)
also documents transverse shifts in the original slice stacks. Its
published segmentations cover the lower extremity, not the arm-motion
chain needed here.

The merged thorax and abdomen listings contain every integer index
from 1280 to 1900 (621 entries; 234 duplicates in the two full directory
listings). Listing coverage is not pixel or soft-tissue completeness.
This check downloaded and measured 112 actual 2048×1216 source frames,
including 51 adjacent 1-mm-index pairs in intervals around suspected
steps. It did not download the complete stack or resample the source.

The screen measures coarse transverse shift from the external outline
and separately from internal trunk texture. Two held-out lateral texture
windows check whether the same shift improves the arm areas, without
using them to choose the flag. Three adjacent pairs matched all four
windows at a 12-native-pixel step along the raster X axis:

| Moving frame to fixed frame | Shift in native pixels | Outline IoU, original → shifted | Trunk texture, original → shifted | Left/right texture after shift |
| --- | ---: | ---: | ---: | ---: |
| 1361 → 1360 | −12 | 0.97717 → 0.99379 | 0.44148 → 0.91043 | 0.91027 / 0.88829 |
| 1391 → 1390 | +12 | 0.97903 → 0.99668 | 0.53298 → 0.93866 | 0.94408 / 0.94254 |
| 1417 → 1416 | −12 | 0.97638 → 0.99447 | 0.44597 → 0.90065 | 0.93090 / 0.94593 |

These abrupt same-direction shifts are consistent with a frame offset,
not an anatomical bend. No global coordinate transform, attenuation,
part segmentation, articulation, or source qualification follows from
this test. The filters cannot certify that the remainder of the stack
is aligned. Use the aligned source or validate every local seam and
external scale before attempting a material model. This does not
unclip the existing separate CT data; do not paint a new arm over it.

`python scripts/research/screen-vhp-arm-stack.py` checks synthetic
known shifts, the axis signs, and rejection of empty features.
Pass a folder of original `a_vmNNNN.png` (or `NNNN.png`) files to
produce the JSON report with per-pair SHA-256, coarse shifts and scores.
Dependencies are NumPy, SciPy and Pillow. No images are committed.
