# Regional rendering validation

This pass changes how the projected image is formed across the existing 38 examinations, without replacing every anatomy source. Acquisition and room positioning continue to use the same regional transformation.

| Acquisition path | Change | Regression |
| --- | --- | --- |
| Chest PA and AP | Registered pulmonary and cardiac geometry for both frontal views; centre and source selector keep their existing semantics. | Chest source selection, collimation and all projection browser checks. |
| Chest lateral | Independent middle-range display curve, including when learners change brightness or contrast. Existing lateral atlas remains in place. | Contrast and collimation regression; matched before/after at the same technique. |
| Abdomen, pelvis and supported spine projections | Interpolate the existing registered density samples along the same rays rather than taking nearest voxels. | Uniform 60 mm water slab, partial-volume midpoint, move/rotate and field isolation. |
| Limbs, facial bones and remaining mesh projections | Constrained rounding of the derived soft-tissue boundary. The closed surface used for acquisition moves with the room model. | Watertight separated fixtures, flexion, tissue-only pixel coverage and shared pose. |
| All detector paths | Correct the scatter estimate at the receptor boundary. Non-chest post-processing preserves thin edges and limits glare without sharpening random noise. | Uniform detector flat field, scatter and grid response, dense detail and outside-field masking. |

The all-projection browser check proves each exam opens and produces a nonblank exposure. It is not a clinical image acceptance test. In particular the lateral chest anatomy, true open-mouth odontoid and facial positioning, joint-specific articulation and clinically qualified regional reference images still need review. The change does not add a CT workspace or switch rigid regions to a new source.

## Release hold: positioning corrections are not anatomical acceptance

* Lateral chest receptor contact now uses rotated detector coordinates. The left flank no longer penetrates the detector in the tested contact zone. This does **not** repair arm articulation or qualify the lateral chest image. A matched scatter-suppression experiment exposed more structure but produced unacceptable noise and is not included. A prototype that deformed the arms and skin together introduced envelope artifacts and is also excluded.
* Occipito-mental views now face the receptor and have adjustable rigid head extension. They retain their distinct beam angles. The same posed mesh drives the room and the exposure; clinical demonstration of the orbital floor and sinus regions remains unverified.
* In the workspace, lateral chest and odontoid are labelled positioning-only. Do not interpret an all-projection nonblank pass as proof of those images being suitable for critical analysis.

Geometry reference: [ICRP posture comparison for lateral chest](https://www.icrp.org/admin/2024-07-22_TG113-Workshop_D-Sutton.pdf#page=18); [Al-Mustaqbal University, facial bone positioning](https://uomus.edu.iq/img/lectures21/MUCLecture_2024_71316552.pdf#page=58). The source files and any numerical test fixtures are not clinical acceptance images.

### Shared shoulder/skin candidate: failed containment

The independently fitted MakeHuman surface is closed and consistently wound at rest, but it failed the new offline containment screen against the existing registered chest. An area-weighted sample found 31 of 38 required structures below the provisional 99% containment gate, including both lungs and most lower ribs. A known enclosing fixture passes the same check. This fit is not an eligible anatomy source for either the room or the X-ray. Next qualification requires a tighter source fit, testing the same fitted skin and bones in both the arms-down and raised-arm poses, and reviewing matched lateral reconstructions for the thoracic spine and posterior lung recesses. The gate is a geometry precondition, not clinical validation.

Reproduce with `python scripts/qualify-makehuman-chest-fit.py` after producing the existing registered chest pack and MakeHuman rest fit. It requires NumPy, trimesh and rtree; it returns 2 if the candidate fails and writes per-structure results next to the rest-fit report.

### Lateral chest: source-fit and arms-up review

An offline candidate corrects the MakeHuman torso surface around the registered
skeleton and organs, preserving the source organs unchanged. It turns the two
humeri and their weighted skin around the same shoulder pivots. The resulting
triangle buffers feed both the real room preview and the reconstruction, without
a separate volume. The lateral comparison pins the T7 landmark to the same
receptor distance, so a 3.46 mm difference from automatic detector contact does
not contribute to the before/after change. The review assets cannot be selected
in the workspace and are not in the deployment bundle.

| Screen | Result |
| --- | --- |
| Same area-weighted surface samples, 44 structures × 480 points | Initial fit failed 31 structures; adjusted rest and raised meshes each enclosed at least 478/480 points for every tested structure. |
| Closed, consistently wound, no degenerate faces | Both adjusted poses passed; this does not exclude self-intersection. |
| Shoulder strain and shaft clearance | Rejected: 84 raised triangles exceeded the provisional area-ratio bounds (0.2×–4×). Both humeral shafts still extended about 14 mm below the higher apex in source height. |
| Matched 120 kVp, 4 mAs, 180 cm reconstruction | Room and attenuation both changed with the same pose. On visual inspection, the raised shoulder skin has a visible fold, and the upper lungs, spine and posterior recesses are still not clear enough. |
| Separate shoulder-girdle experiment | Rejected: a trial adding 10° clavicular elevation and 20° scapular upward rotation moved both shoulder blades and clavicles partly outside the skin. Those transforms are not included. |

Next fit the shoulder girdle and adjacent skin as a coupled system before
qualifying apex clearance and reviewing the lateral image. The current chest
pack does not contain forearm or hand bones. No application anatomy, selector,
or production deployment was changed.

Reproduce after the existing registered-chest acquisition and rest-body fit,
with NumPy, SciPy, trimesh and rtree (optionally embreex for faster containment).
Use the node review renderer after the fit report is written. Exit 2 means the
fit was rejected and the output is for offline investigation only.

```sh
python scripts/fit-makehuman-review.py
python scripts/fit-lateral-chest-review.py
node --import tsx scripts/render-lateral-fit-review.ts
```

### Coupled shoulder-girdle pass

The second offline fit raises each collarbone about its medial joint, carries
the shoulder blade at the lateral clavicle, and moves the humeral head with its
socket while rotating the arm. The same fit drives the nearby skin, with local
fairing and a triangle-area constraint. Attachment anchors are checked and the
review renderer verifies the six moving bones remain rigid and that lungs,
ribs and other stationary anatomy do not move. The simplified axes are
informed by the direction of motion in [Ludewig et al., 2009](https://pmc.ncbi.nlm.nih.gov/articles/PMC2657311/);
they are not a measured kinematics model.

| Matched screen | Result |
| --- | --- |
| Sampled containment | All 44 structures pass in both arms-down and raised poses. |
| Humeral shafts in source height | Raised shafts are 23.5 mm above the higher apex, compared with 13.8 mm below it in the humeri-only test. |
| Perspective view at the same T7 detector distance | Projected shaft overlap with the union of both lungs goes from 1,605 to 0 pixels on the 175×215 mask. The top-30-mm apex-only mask has no shaft overlap in either pose. This measures shafts only, not the arm skin, clavicles, scapulae or image readability. |
| Local skin strain | Six area outliers remain, down from 84 in the previous raised candidate. The screen threshold is unchanged. |
| Non-adjacent skin crossings | **Failed**: 212 pairs at rest and 266 raised. Of those, 92 and 204 respectively touch the shoulder band defined in rest coordinates. Being closed and consistently wound did not detect those folds. |

The comparison still shows an axillary fold and insufficient posterior
thoracic detail. The next candidate needs an intersection-free shoulder and
axilla at rest and during motion, not a contrast-only adjustment. No CT
workspace, application anatomy, or production release was changed.

Run the coupled candidate explicitly; exit 2 is a rejection, not a build error:

```sh
python scripts/test-shoulder-girdle-fit.py
python scripts/fit-lateral-chest-review.py --coupled-girdle
node --import tsx scripts/render-lateral-fit-review.ts
```

An optional follow-up re-extracts the skin from the **posed mesh** on a 4 mm
lattice, with no scan data. Both the room and radiograph use this new skin
surface and the same posed bones. The sampled containment and disjoint
triangle crossing screens pass at both endpoints (zero detected crossings,
one watertight shell each). This reconstruction grows the whole-body shell
volume by 5.9% at rest and 6.5% raised, and changes the vertex topology, so
the original rig and its strain rejection still stand. Intermediate poses,
skin surface accuracy, interactive performance and diagnostic image detail
have not been qualified. The re-extracted shell remains offline.

```sh
# Install the optional scikit-image dependency for this review.
python scripts/fit-lateral-chest-review.py --coupled-girdle --extract-shell
node --import tsx scripts/render-lateral-fit-review.ts
```

### Volume-matched skin through shoulder elevation

The new offline motion pass fits a smooth signed-distance contour to the
same posed skin, selecting the contour to match the signed volume of that
input mesh rather than padding the outward edge. It simplifies small surface
triangles before the independent containment and crossing checks, not by
weakening either threshold. Bones and organs retain their registered
geometry and the same shoulder-chain motion. No clinical volume data is used.

The pass samples 0°, 40°, 80°, 120° and 165° against the same registered
anatomical surface samples. It rejects any pose with a split or open shell,
degenerate faces, detected non-adjacent crossings, more than 2% signed
volume error, or any required structure below 99% sampled containment.
These are discrete engineering checks. They cannot prove continuous motion,
clinical positioning accuracy, or equal soft-tissue thickness everywhere.

```sh
# Offline dependencies in addition to the previous fit: scikit-image and fast-simplification.
python scripts/test-shoulder-girdle-fit.py
python scripts/validate-chest-motion.py --export-pair
node --import tsx scripts/render-lateral-fit-review.ts build/radregistry-source-review/motion-review
```

**Measured outcome:** the full five-angle screen passed. Each pose enclosed
all 44 tested structures at the existing threshold, had no detected
non-adjacent crossings, and stayed within 0.26% of the input signed volume.
The previous 4 mm shell grew 5.9%–6.5% at its two tested endpoints. Average
neighboring-face angle in the shoulder band fell from 5.16° to 3.92° at rest
and from 5.43° to 4.25° raised. Two sub-0.04 mm edge collapses corrected one
sliver at each of 0° and 40° without loosening the degeneracy threshold.
The six synthetic fit tests and full application build passed. The improved
surface is still offline: it does not yet establish interactive pose
continuity or adequate lateral detail behind the heart and diaphragm.
