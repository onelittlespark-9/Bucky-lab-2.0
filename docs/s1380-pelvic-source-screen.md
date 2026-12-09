# AP pelvis donor screen: TotalSegmentator s1380

**Decision: do not use this volume as a continuous normal AP pelvis
source.** The current s1397 pelvis starts inside the labelled hips
and femurs. The alternate s1380 scan appears to offer more inferior
coverage: its labelled femurs reach the first source plane, and
both hip labels start 54 mm above that plane. But the native volume
has an abrupt discontinuity at precisely that lower hip boundary.

## Source and measurements

We screened the [TotalSegmentator 2.0.1 archive record](https://zenodo.org/records/10047292)
(CC BY 4.0; cite [Wasserthal et al.](https://doi.org/10.1148/ryai.230024)),
subject s1380 distributed by [PyVista](https://docs.pyvista.org/api/examples/_autosummary/pyvista.examples.downloads.download_whole_body_ct_female).
The exact [mirror revision](https://github.com/pyvista/data/tree/5a3de12d34c24aa5dd5e5db1cbc2defebc0d4da3/Data/whole_body_ct)
and SHA-256 for the native and resampled files are in
[the numerical receipt](evidence/s1380-pelvic-source-coverage.json).
The existing archived browser volume is byte-identical to intensity
conversion of the resampled PyVista source. No external patient
images or voxel packs are added to this repository.

| Measure | Native 1.5 mm, planes 35–36 | Resampled ~3 mm, planes 17–18 |
| --- | ---: | ---: |
| Mean absolute HU difference on union of body-threshold pixels | 161.6 HU | 109.3 HU |
| Median of six adjacent plane pairs on either side | 25.0 HU | 26.3 HU |
| High-density (>300 HU) overlap (IoU) | 0.140 | 0.333 |
| Left/right femur voxel-mask plane overlap | 0.624 / 0.636 | 0.560 / 0.589 |

The original CT and label grids match exactly. In privately reviewed
axial and coronal grids, both femoral shafts, nearby soft tissue and
the external outline change abruptly at the same boundary. The first
hip-labelled native plane is slice 36, so keeping only the superior
block would put the lower ring directly at the crop. The scan's
continuity does not improve by using native instead of resampled data.
The magnitude and cause of any physical gap were not established.
These are source-continuity measurements, not clinical cutoffs,
a pathology determination, or a claim about all uses of this scan.

## Reproduce without touching the app

With Python 3.12, NumPy 2.3.5, nibabel 5.4.2 and VTK 9.5.2, pass
the two pinned ZIP files to:

```sh
python scripts/research/screen-s1380-pelvis.py s1380.zip s1380_resampled.zip \
  --output /tmp/s1380-pelvic-source-coverage.json
cmp /tmp/s1380-pelvic-source-coverage.json docs/evidence/s1380-pelvic-source-coverage.json
```

The script checks input digests before reading; a swapped-source
test must fail without a receipt. It verifies source axes, registered
labels, exact browser volume match, the discontinuity metrics and
nearby controls. Do not stitch across the break, import the archived CT
into Radiography, or use the female scan to fill the male scan.
AP pelvis stays positioning-only. Continue with another proven
continuous source or qualify the existing same-atlas reconstruction
against a licensed AP pelvis reference. Neither is approved here.
