# Elbow room: replace the stepped synthetic exterior

This change is stacked on the detector rotation guard (#49). The existing
elbow pack holds three bones and 27 muscle structures. The app used a
surface made from the faces of occupied voxels; a light pass could not
remove the coarseness of that shape. Its 16,464 faces also contained 65
edges shared by more than two faces.

The interactive AP and lateral examination now uses a closed interpolated
surface, fitted in the same source coordinates and posed with the same
hinge. Interpolating the regular source mask by itself let a few peripheral
muscle tips escape, so the accepted fit preserves the occupied *muscle*
mask as well as bone. The one outward-wound shell has 44,068 faces and
no non-manifold edges. Bone and muscle vertices do not move relative to
the old model. The exact skin entering the 3D room and tube's-eye display
also attenuates the X-ray; this is not a lighting or camera filter.
Fixed Learning reconstructions retain their existing envelope.

Independent projected triangle intersections and sampled source points
check supported bends, including AP and lateral at the upper limit.
All 4,698 sampled bone and 10,578 sampled muscle points were inside the
new shell in each tested setup. Under matched detector fields, compared
to the stepped synthetic control, the p95 skin-chord change at the
default AP and lateral poses was 6.06 and 6.80 mm. At an AP 100° stress
pose, where the bend goes across the beam depth, it was 11.01 mm.
The field mask is preserved; small soft-tissue attenuation changes are
expected and not clinical calibration. The +17° maximum axial rotation
at the 90° lateral setup remains in place with the new shell.

For now the interactive bend stops at 100°. At deeper bends the
approximate hinge and tissue blend fold or let internal source points
exit the shell in **both** variants. For example, at 130° the new
surface missed 145 of 4,698 bone samples and 865 of 10,578 muscle samples.
The angle limit is a simulator constraint, not a clinical recommendation
or a claim that the hinge is anatomical. The cropped arm ends, muscle
detail, and full articulated patient remain open.

Matched Chromium room captures in focused AP/lateral at 390 and 1280 CSS
pixels show less local skin grain. For example the fraction of interior
pixels with abrupt changes fell from about 1.19% to 0.37% in AP and from
1.50% to 0.59% in lateral at phone width. This metric excludes the
silhouette and doesn't establish clinical realism. The physical shape,
tube's-eye and exposures were also compared visually, and the captured
number of attenuating rays stayed within 1%.

```sh
node --import tsx scripts/validate-elbow-shared-skin.ts
node --import tsx scripts/validate-elbow-detector-clearance.ts
BASELINE_URL=http://127.0.0.1:4195 CANDIDATE_URL=http://127.0.0.1:4196 \
  ELBOW_CAPTURE_DIR=/tmp/elbow-evidence node scripts/compare-elbow-skin-browser.mjs
```
