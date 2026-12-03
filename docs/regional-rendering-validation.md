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
