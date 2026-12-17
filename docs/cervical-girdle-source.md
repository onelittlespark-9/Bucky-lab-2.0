# Shoulder-girdle prerequisites for lateral cervical repositioning

Offline evidence for build 367, following the C7–T1 coverage and signal audit in #124. No new asset, repositioning control, clinical qualification or deploy.

The [PyVista example](https://docs.pyvista.org/api/examples/_autosummary/pyvista.examples.downloads.download_whole_body_ct_male.html) is TotalSegmentator v2.0.1 subject s1397, CC BY 4.0. Obtain the [publisher's resampled archive](https://raw.githubusercontent.com/pyvista/vtk-data/master/Data/whole_body_ct/s1397_resampled.zip) and run `python scripts/review-cervical-girdle-source.py <archive>` in a prepared checkout (NumPy, SciPy and VTK). The script pins the archive digest and current regional metadata. It verifies all **6,988,800** original HU values after the same clamp used by the existing ingestion code, then verifies origin, spacing, dimensions and direction of each binary mask against that scalar grid. The mask audit thus uses the same patient, not the separate regional atlas shoulder.

| Mask | Left in cervical crop / full native | Right in cervical crop / full native |
| --- | ---: | ---: |
| Clavicle | 1,433 / 1,433 | 1,500 / 1,500 |
| Scapula | 5,242 / 5,770 | 5,316 / 5,647 |
| Humerus | 7,688 / 7,688 | 7,884 / 7,884 |
| First rib | 617 / 617 | 606 / 606 |

C7 (852 mask samples) and T1 (1,116) are fully retained. The inferior source cutoff instead intersects both scapulae, losing 528 left (9.2%) and 331 right (5.9%) mask samples, with occupied rows on both sides of the cutoff. The native scapulae extend down to source indices 125 and 129; extending below current index 140 could retain them but would not qualify a moving patient.

The native resampled masks assign 68 left and 49 right **identical voxel centres** to both scapula and humerus, near the shoulder interface. No shared centres survive erosion of both masks by one grid cell (six-connectivity). This is a boundary-label ambiguity on the roughly 3 mm grid, not proof that bones physically intersect in the patient. Other nearest-centre numbers are descriptors, not measured joint-space widths or verified hinges. The names in the provided segmentation archive identify neither rotator-cuff layers, deltoid/trapezius, nor capsule or tendon interfaces; the unlabelled soft tissue nevertheless exists in the original density. Neither a pair of boxes nor a rigid local slide of coarse masks is sufficient for coupled motion.

Next use a higher-resolution same-source interface (or another fully matched licensed patient), validate joint surfaces and soft-tissue support, and only then evaluate actual coordinated repositioning with the same patient in the room and ray model. Do not enlarge the field, shift isolated bones, enable an adapted view, or reuse a separate atlas shoulder to paper over this source limitation.
