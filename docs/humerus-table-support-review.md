# Shared detector and table support: Humerus AP and Lateral

The upper-arm workspace previously used only the central patch of the regional mesh to place the anatomy in front of the receptor. This missed other parts of the same source mesh within the actual detector housing and tabletop. In the neutral lateral view, the geometry overlapped the housing by 97.45 mm. AP did not overlap at neutral, but did at reachable rotation and translation settings.

Both Humerus views now use the existing finite equipment solver before splitting into the room, tube's-eye, teaching and exposure paths. It adds only the minimum shared depth shift required by the actual equipment footprint and the solver's existing 0.25 mm numerical clearance. Patient translation, rotation, layer identities, tube, field and receptor are not changed by the correction. The neutral AP array is unchanged.

| Actual workspace settings | Before: housing / table clearance | After | Primary ray sums changed by >0.02 |
| --- | ---: | ---: | ---: |
| AP, +45° rotation, −100 mm vertical | −54.43 / −22.43 mm | +0.25 / +32.25 mm | 60,162 |
| Lateral, neutral | −97.45 / −65.45 mm | +0.25 / +32.25 mm | 89,829 |

The tests sweep 126 real source poses across the UI rotation and translation ranges, verify the projected extent of every native humerus vertex inside the neutral full receptor, and confirm identical collimation masks for the ray comparisons. The browser gate opens the actual simulator and takes exposures at phone and desktop layout widths in Chromium and WebKit.

This resolves equipment intersection, not elbow flexion or whole-body positioning. The source remains a rigid regional atlas crop. The measured depth shift and coverage are simulator geometry, not clinical technique or comparative fidelity qualification.
