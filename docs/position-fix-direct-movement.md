# Position Fix: direct movement and correction comparison

Inspired by the interaction demonstrated in the [WhiteBadge correction reel](https://www.facebook.com/reel/1502870035152948) (distinct physical movements solve different projected alignment faults); no images, animation, or proprietary assets are copied.

All nine existing Position Fix exercises now let the learner choose the movement, without suggesting the correct one:
- **Move anatomy**: translate the whole registered region in the fixed field, horizontally or vertically.
- **Rotate anatomy**: drag sideways to change the existing medial/lateral rotation. The tube angle and both translations are held constant.
- **Tilt the beam**: drag vertically to change the existing tube angle. Patient pose and centring remain fixed.

The sliders and discrete buttons remain available for fine adjustment and keyboard access. All gesture changes pass through the same bounded movement values, same positioned regional geometry, and same acquisition path as before. The most recent completed image is displayed while reconstruction catches up; correction checking stays disabled while an image is stale.

The original error is a separate reconstruction of the starting case, cached for comparison, not a reset or image transform. Switching between original and current does not change the selected movement, patient pose, beam angle, detector or field. Original is read-only. The worked correction and image-level landmark feedback remain gated behind the existing reveal.

This is educational regional radiography practice, not a C-arm simulator or a clinically validated range of joint motion. No anatomy, detector physics, technique, standard radiography defaults, assessment thresholds or unrelated draft changes are included. The new controls are translated into Polish; the existing broader Position Fix localization remains a separate draft.

Regression coverage:
- existing all-nine numerical tests and browser exercises;
- direct rotation on knee/wrist/ankle and tube tilt on knee/DP foot, asserting control-axis isolation and changed reconstructed pixels;
- original/current exact pixel recovery, original read-only, state preservation, and hidden original guides;
- original moves, keyboard, support and separate fresh Radiography workflow remain tested.
