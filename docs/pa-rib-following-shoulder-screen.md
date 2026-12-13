# PA shoulder roll: rib-following geometry screen

Offline only. This extends the [rigid shoulder screen](pa-shoulder-motion-screen.md).
It does not add a learner control, change the PA pose or x-ray generator,
or claim realism qualification. The motion here is an engineering trial,
not a prescribed clinical angle or movement.

## What differs

Rather than sweep predefined shoulder angles, guide the same native rib-near
scapular patch tangentially around axial contours derived from the actual rib
pack. Use robust sectional radii and interpolate at each point's own height.
These elliptical contours steer the direction only: actual native rib vertices
supply the pointwise stand-off fit and native rib triangles supply the collision
check. The whole clavicle is rotated about its fixed sternoclavicular point. Its
acromioclavicular attachment then sets the scapular pivot. The proximal humerus
follows the complete scapula transform so the socket relationship does not
change. Both sides are solved and measured on their native geometry.

Fit three separate rib-distance penalty weights. For each, continue from neutral
through 0.25, 0.5, 0.75 and integer guidance steps through 32. Record solver
convergence, native triangle contacts versus neutral, pointwise rib-distance
drift on a fixed patch, new escapes outside the two-axis outer skin envelope, and
overlap with each independent lung silhouette on the fixed native PA detector.
The neutral has to reproduce 7,260/7,108 overlapping samples first.

The closest native rib vertex is a mesh-resolution-dependent distance proxy.
Counts of intersecting triangle pairs are discrete checks, not a measurement of
intersection volume or proof of continuous clearance. The outer envelope screen
is necessary only. It does not check muscles, chest-wall dynamics, soft-tissue
thickness, internal attenuation, or every exterior triangle. A clear lung
silhouette alone does not qualify a pose.

## Reproduce

Use the hash-guarded RadRegistry-credited PA asset pack and landmark index from
the earlier screen. From the repository root, with NumPy, SciPy and VTK:

```bash
OPENBLAS_NUM_THREADS=1 python scripts/review-pa-shoulder-slide.py \
  --output build/pa-shoulder-slide.json
```

The screen writes diagnostics outside the bundle, not an asset. No new data
source or clinical image was integrated.

## Result: no usable motion path

- None of the three tracks passed even the first nonzero guidance step.
  At 0.25°, every fit had 105 left clavicle–sternum intersecting triangle
  pairs versus 103 in neutral. These are already intersecting native
  surfaces at rest, not a zero-collision joint. The right had 125–127
  versus 127 in neutral at that first step. The new left intersection
  counts occurred before any sampled tissue escaped the old skin.
- Five later endpoints passed the sampled contacts, old-exterior and
  5 mm rib-distance drift screens, but none was reachable via its
  screened motion track. The best retained 5,240/5,078 overlap samples
  versus 7,260/7,108 (about 28% fewer on each side); its rib-distance
  change at the 90th percentile was 4.75/4.90 mm. At 3 mm no endpoint
  passed all three screens; at 8 mm six did. These distances are
  sensitivity checks, not clinical limits.
- Seven endpoints cleared both projected lungs; none fulfilled the
  bony and old-exterior guards. The first such case also added a right
  clavicle–scapula contact group, changed pointwise rib stand-off
  by 17.58/17.59 mm at the 90th percentile, and newly put 531/531
  sampled points outside the old skin. No deformation was attempted
  after the necessary native joint gate failed.
- Two independent runs gave identical JSON (SHA-256
  `972f546e7bf5fb8ca12d89619be031814f3eb58706c99b19bc3ece2f63efbb90`).
  The prior rigid-screen JSON also reproduced its original checksum.
  Matched neutral, partial and zero-overlap diagnostic silhouettes
  were visually inspected; these are not radiographs.

Before trying another projection-driven pose, first obtain an anatomically
supported sternoclavicular neutral fit and a contact-preserving path. Only then
fit a common deforming exterior and tissues. Do not erase the shoulder blades,
set a collision tolerance from this test, or copy an attractive endpoint into
the app.
