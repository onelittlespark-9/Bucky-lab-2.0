# Hand PA and oblique: contact before exposure

The registered hand now clears the finite detector housing and supporting
table surface before room, tube-eye, teaching geometry and ray projection
are calculated. The existing AP hip contact calculation is reused unchanged.
The correction is the smallest common detector-depth translation, with
0.25 mm numerical separation. It preserves the pose, including joint
flexion, and does not change collimation or simulate a clinical gap.

| Reproduced setup | Housing, before → after | Table, before → after | Primary samples changed at fixed field |
| --- | --- | --- | --- |
| PA, +25°, x=−50 mm, y=+65 mm | −21.38 → +0.25 mm | −8.44 → +13.20 mm | 4,942 |
| Default oblique | +3.24 → +13.05 mm | −9.56 → +0.25 mm | 1,318 |

Primary samples count changes greater than 0.12 line-integral units.
Neutral PA is already clear and is left exactly alone. The AP hip solver
and its outputs are unchanged from its parent draft.

The hand envelope test adds 50 rigid poses and six flexed poses across the
two routes. The browser test drives both exams from Radiography at 390
and 1280 pixels, comparing the room, tube-eye and actual exposure
against the parent draft. This contact fix is not clinical validation of
the skin, flexion model, metacarpal overlap or digit joint spaces.
