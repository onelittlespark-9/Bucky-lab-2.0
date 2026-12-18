# PA chest rotation: projected teaching landmarks

The existing Image critique & reporting PA rotation case compares two acquisitions of the same registered chest at 0° and 4° yaw, with fixed receptor, field and technique settings. This change adds evidence to the existing post-answer comparison, not another case or a change to the acquired frames.

The guide samples small medial clavicle patches (TA2 1168 L/R) and a posterior T3 patch from the pinned teaching model, carries those exact source vertices through the reconstruction's patient transform, then projects the patch centroids through the same focal spot to the detector. It checks the real captured mask before applying display laterality. A projected posterior midline point is a teaching aid, not a measured patient MSP or proof that the relevant landmark is diagnostically visible. The displayed horizontal gaps are simulator millimetres, not an accept/repeat threshold.

For this source and setup: 0° gives 16.7/17.1 mm (image left/right); +4° gives 27.4/6.5 mm; −4° reverses the effect to 6.1/27.7 mm. The build validator checks the direction of change, display flip and clipped/missing-source suppression. The browser check verifies no guidance or comparison before both answers, two overlays only after opening feedback, unchanged original image bytes and distinct matched acquired frames at phone and desktop widths.
