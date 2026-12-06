# Shared patient skin preview

Visual reference: the [RadRegistry positioning simulator](https://www.radregistryprep.com/simulator)
shows an articulated patient on the table rather than a static atlas.
Its interactive views require sign-in; this does not reuse its renderer
or assert how its skin is implemented.

Bucky Lab's two optical views had different hard lighting curves; the
tube's-eye view also enlarged a coarse positioning raster. Both now
use the same soft matte response on the posed exterior, and the
tube's-eye view samples skin and its depth-occluded layers at up to
twice the prior rate, within the same 512 × 640 cap. Equipment lighting,
field geometry, patient vertices and X-ray acquisition are unchanged.

On paired 390 px Chromium captures, the 95th-percentile adjacent
luminance jump across the common opaque skin interior (normalised to
the original raster, excluding silhouette edges) was 7→4 for Chest PA,
7→5 for Abdomen AP, 16→11 for facial OM, 11→6 for Forearm AP, 10→7
for Femur AP, and 18→11 for Foot DP. This measures less visible
grain, not better proportions, positioning or clinical realism.

`node scripts/validate-knee-browser.mjs --optical` captures these six
views on both 390 and 1280 px; repeat under `BROWSER=webkit`.
With `SURFACE_BASELINE_DIR` it requires both optical canvases to
change but retains every acquired X-ray capture byte-for-byte.
The build also checks focal alignment, skin geometry immutability,
stability on mixed winding and the fixed preview pixel cap.

The coarse head/femur underlay, cropped chest, partial source-body
context and calf opening remain visible. The next geometry passes
must fix the actual registered exterior when the mesh silhouette is
wrong. This is not a full-body model or a comparative realism sign-off.
