# Ankle AP and mortise: follow the projected overlap

The shared left-ankle mesh already turns the bones and envelope together for
mortise. Do not change the foot hinge, nominal pose or exposure
just to force an exact clinical appearance. What was missing from Position Fix
was an explanation the learner could see change on both exposures.

At 110 cm SID, 60 kVp, 3 mAs, zero tube angulation and the same fixed
simulator field, the native distal tibia and fibula share the following
sampled width on the detector:

| Setup | Relative to the mortise preset | Projected overlap |
| --- | ---: | ---: |
| An extra turn in the wrong direction | −18° | 11.44 mm |
| Starting exercise, near AP | −16° | 10.62 mm |
| Exact AP geometry | −15° | 10.20 mm |
| One medial step from the starting exercise | −14° | 9.79 mm |
| Worked mortise | 0° | 5.17 mm |

The overlay follows the displayed projection coordinates. The segment
comes from intersecting the exact posed tibia and fibula silhouettes along a
row 10 detector mm above the projected upper talus and intersecting their
covered spans. It is withheld if the relevant contours leave the field or the
common span is ambiguous. This is not a measurement of the syndesmotic clear
space, the entire ankle mortise, a weight-bearing comparison, or a clinical
repeat threshold. More rotation can reduce this one measurement further
without making a better image. Check the tibiotalar and lateral spaces too.

The existing Mikael Häggström [AP reference](https://commons.wikimedia.org/wiki/File:X-ray_of_normal_ankle_-_frontal.jpg)
and [15° internal-rotation reference](https://commons.wikimedia.org/wiki/File:X-ray_of_normal_ankle_-_15_degrees_internal_rotation.jpg)
are CC0. They show why to compare the fibular relationship and the joint
spaces rather than the toe direction alone. Their crop and magnification
are not matched to the model, and translucent cortices in an X-ray are not
equivalent to silhouette intersection. The model still shows some overlap
and does not recreate the reference joint space; it is not qualified against
either image. [Pneumaticos et al.](https://pubmed.ncbi.nlm.nih.gov/11858329/)
measured rotation-dependent differences in cadaver radiographs, not a fixed
clinical cut-off for this simulator.

The learner must reveal the worked correction before any guide appears. Live
data updates only after the matching frame renders. The bar is separate from
the acquisition canvas and cannot alter or leak into a Radiography exposure.

Validation: the offline gate tests coincident AP geometry, the simulated
wrong/correct direction, fixed field, and clipping suppression. The browser
gate exercises the worker output and guide at phone and desktop widths and
then acquires unannotated AP and mortise exposures through the main simulator.
