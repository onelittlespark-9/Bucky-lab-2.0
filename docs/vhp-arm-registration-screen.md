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

## Contiguous block placement proof

The reproducible screen now rejects gaps, large unconfirmed jumps, or
an offset that does not match both held-out arm windows. Its placement
check tests whole-channel integer shifts on a padded native RGB canvas
and verifies exact pixel recovery on every slice. A matching source
mask must receive the same transform. The SHA-256 hashes are of the
padded RGB frames in order, not an anatomy or clinical validation hash.

| Independent window | Frames verified | Corrected seams | Padded RGB SHA-256 |
| --- | ---: | ---: | --- |
| 1340–1430 | 91 | 3 | `d3ed12f8491a9866c41f3e79fe3e827e4ed889b7009e7416415fe21dce642d72` |
| 1590–1660 | 71 | 0 | `f8d42aa7a6c6315fedb2a9447e282c9c1218f52da76597c4c2d8124f3aade385` |

For 1340–1430, the cumulative X placements after the three seams were
−12, 0 and −12 px, with y unchanged. Directly overlapping the actually
translated contours reproduces the previous seam IoUs at 0.99379,
0.99668 and 0.99447. All other adjacent pairs in those windows had a
zero best shift at the four-pixel screening resolution. Do not
interpret this as zero subpixel registration error.

Rerun `python scripts/research/screen-vhp-arm-stack.py /path/to/window --block 1340 1430 --verify-placement`.
For the second window use `--block 1590 1660`. Each is anchored
independently; nothing here registers the unscreened gap between them.
The coarse connected-mask check found one large optical component
in each window, not independently movable arms. It is sensitive to the
coarse foreground mask and should not be read as an anatomical contact
or segmentation finding. Do not use component IDs as arm joint labels.
No elbow identification, material attenuation, skinned pose, or app
integration was inferred from this alignment.

## Gap audit: 1340–1660

All 321 source PNGs and their 320 consecutive adjacencies were checked.
The three previously verified position shifts are still present. A
different kind of break prevents joining the two blocks: images
1505–1507 contain visibly degraded foreground at the lateral limb/torso
boundary. The copies in both the NLM thorax and abdomen directory trees
are byte-identical at 1504–1508, so changing the catalogue route does
not restore tissue. Printed plate IDs also change after 1505. These
facts do not establish a physical cause or exact anatomy beyond the
visible image evidence.

At 1505→1506, the best outline-only offset is `[+8, −76]` raster
pixels, with only 0.61680 overlap; the internal texture instead peaks
at `[−4, 0]` with 0.22623 correlation. The adjacent errors on the
other sides of the degraded interval have a best offset of zero, so
a zero offset cannot certify continuity. The tool now stops on low
adjacent outline overlap in this source window rather than silently
accepting a zero-shift discontinuity. It also pins the input file
sequence by hash, and rechecks file identity before accepting the
placement.

| Verified window, independently anchored | Frames preserved | Padded native RGB SHA-256 |
| --- | ---: | --- |
| 1340–1504 | 165 | `ba9be1ed9a4fe7260900201b6128f76a8636090831f711a40196876cce1f6070` |
| 1508–1660 | 153 | `6a750589b6ecb28a836f32718d96d4989a48761a7d7ce28b515662ed27f8b2ee` |

The file-sequence digests (ordered UTF-8 lines `slice:sha256\n`) are
`490e30db863ab63c6f990f38c0a2b9f28c5fc21119fa3b7f6cb12a810669da95`
and `7887442bccac96f4efce7d4f4b9f1ebe009898edf3732ee934da5d37e91f265e`.
The blocks are not a continuous reconstruction. No interpolation,
replacement anatomy, or in-app change was made. The separate
[same-specimen donor check](vhp-elbow-donor-screen.md) likewise rejects
the available upper-limb bone meshes as complete elbow donors.
