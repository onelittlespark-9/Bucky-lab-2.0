# Lateral elbow: stop axial rotation before it crosses the detector

With the current elbow model, neutral AP and neutral 90° lateral both
clear the tabletop detector. Allowing +45° axial rotation at 90° flexion
put the shared exterior at z = −161.49 mm, behind the room's detector
front (z = 0). The same invalid geometry was passed to acquisition.
Lifting the entire geometry by that distance was tried and rejected:
it visibly floated the arm and would have unnecessarily changed
source-to-object distance.

The interactive examination now computes the rotation interval that stays
on the safe side of the detector and is reachable from the selected bend
without passing through it. It checks skin, bones and muscles in the same
posed buffer. Each vertex follows a circular arc; intersect those intervals
and keep whole degrees, with a 0.25 mm numerical clearance. In the reproduced
case a request for +45° stops at +17°. UI feedback distinguishes the selected
request from the actual pose. The same stopped pose drives the room,
tube's-eye and exposure, with no extra translation. The tube, field,
centering, hinge, source and fixed learner reconstructions are unchanged.

The limits describe this simulator's geometry only. They aren't positioning
advice or evidence that the synthetic hinge, overhanging tissue, shoulder
position or arm support is anatomically correct.

```sh
node --import tsx scripts/validate-elbow-detector-clearance.ts
node scripts/validate-elbow-browser.mjs
```

The geometry test checks seven source flexions in both projections and
two translations, both signs of rotation on independent analytic controls,
the first excluded degree, and the no-clearance condition. In the stress
case the accepted position clears the plane while the rejected position
intersects it. The actual detector response changes with the pose, and the
field mask is identical. The browser exercises both restored and limited
poses with real simulated acquisitions.
