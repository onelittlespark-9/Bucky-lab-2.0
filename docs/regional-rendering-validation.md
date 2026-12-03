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
