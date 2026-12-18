# Hand PA versus DP oblique: overlap is not all-or-nothing

The previous Learning copy suggested that obliquity separates the
metacarpal heads. In the existing model, unrotated PA shows more
separation than the default oblique. That is not a reason to flatten
the oblique or sharpen the image to remove normal overlap.

[Clark's Positioning in Radiography, 13th edition](https://www.routledge.com/Clarks-Positioning-in-Radiography-13E/Whitley-Moore-Holmes-Sloane-Anderson-Hoadley/p/book/9781444122350),
chapter 2, pp. 55–57, figs. 2.3–2.4, distinguishes the separate first
and second heads, slight fourth/fifth head overlap in the DP oblique,
and broad superimposition in over-rotation. Learning now explains
the difference between head and shaft overlap.

## Registered geometry witness

`node --import tsx scripts/validate-hand-oblique-profile.ts` uses the
existing Hand mesh, exact PA/oblique presets, the same finite table
support used by the workspace, and a locked 180 × 240 mm detector at
110 cm SID. It clips triangles to native distal 20% and midshaft
35–65% longitudinal bands, then projects each named bone separately
from the focal spot onto a common detector. The third metacarpal is
the registered layer `ta2-1269.l`. The table reports area where both
silhouettes cover the same sample (0.5 mm grid, in detector mm²).

| Setup | 1st/2nd distal | 2nd/3rd distal | 3rd/4th distal | 4th/5th distal | 4th/5th midshaft |
| --- | ---: | ---: | ---: | ---: | ---: |
| PA | 0 | 0 | 0 | 0 | 0 |
| Oblique −15° | 0 | 0 | 0 | 0 | 0 |
| Default oblique (45°) | 0 | 8.25 | 1.75 | 13.25 | 0 |
| Oblique +15° | 0 | 40.75 | 25.25 | 36.50 | 41 |

The same qualitative result is checked at 1 mm sampling. These
silhouettes are not joint-space measurements, radiograph readouts or
clinical acceptance thresholds. The second/third head overlap is
reported, not ignored. Independent finger positioning, detailed joint
spaces, centring geometry and comparative appearance remain open.
No pose, anatomy, detector, acquisition, scoring or release settings
changed. Packs matched the retained build 367 bytes: `hand.bin` SHA-256
`a09cc2bedc4db05f7b367d83fe7822dc0908bef725c1251f024686581dfa912f`;
`hand.json` SHA-256
`581485b72d7f2dc0976240d8878914b3e71a3852c8afdeb41c5843a0e10a57e4`.
