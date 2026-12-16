# PA chest: locate the basal transition before changing the patient

Offline diagnostic, using deployed parent `fcb82c741eccb318b72b18dff81f0ecdcbff133f`. No new exposure settings, model assets, runtime instrumentation, breathing mode, or clinical qualification.

Run from a prepared checkout:

```sh
node --import tsx scripts/review-pa-basal-stages.ts /tmp/pa-basal-stages.json
```

The fixture pins both frontal source digests and repeats #104's neutral PA position, 350 × 430 mm detector, 180 cm SID, 125 kVp, 2 mAs, grid and no noise. It uses the same detector processing from the live source. It traces lung ray depth immediately before and after skin/heart interval handling in a temporary copy of the projector, proving that the line integrals, adjusted signal, mask and final pixels match the original exactly. The continuous silhouette comes independently from projected triangle edges, at detector column centres in clinical display orientation. The wide and tight fields have 99,225 common primary samples, with identical source and occupied lung paths and primary attenuation at every one.

The table shows the 5-pixel contrast band results in the full field for three central columns on each side. Rows increase inferiorly. The strongest signed edge is measured in a basal search window relative to the local silhouette (95 mm above to 4 mm below); side ranges come from each lung's projected bounds using columns with more than 80 mm of vertical span. Scan positions and all 14 columns are reproducible in the JSON. A second 9-pixel band measures the effect of scale.

| Patient side | Display column (mm) | Silhouette bottom | Raw lung chord edge | Occupied lung chord edge | Primary attenuation edge | Detector-adjusted edge | Grey edge |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Right | 86.5 | 336.058 | 245.5 | 245.5 | 245.5 | 245.5 | 245.5 |
| Right | 99.5 | 334.683 | 243.5 | 243.5 | 243.5 | 243.5 | 243.5 |
| Right | 112.5 | 332.543 | 243.5 | 243.5 | 243.5 | 243.5 | 243.5 |
| Left | 269.5 | 335.170 | 275.5 | 275.5 | 276.5 | 275.5 | 276.5 |
| Left | 257.5 | 334.234 | 269.5 | 269.5 | 270.5 | 270.5 | 270.5 |
| Left | 244.5 | 331.823 | 266.5 | 266.5 | 266.5 | 266.5 | 266.5 |

For these six columns the raw chord's strongest fall is about 60–91 mm above the silhouette bottom. Across all 14 sampled columns and both contrast bands, the raw and occupied chord edges coincide. In the full field, primary, detector and grey edges stay within 2 mm of the raw chord edge. This localises the large separation to the posed **source ray-depth distribution**, not the tone curve, detector stage or skin/heart interval handling in this fixture. It does not prove the whole shape is incorrect, identify the physical diaphragm surface from a superimposed projection, establish normal inspiration, or justify moving a contour by the quoted distance. The lowest visible costophrenic tip and the strongest projected attenuation edge are different measurements. Constraining the search to the last 55 mm can pick a different local peak, which is not proof of a detector shift.

Next compare the actual projected basal shape and rib-relative silhouette against adequately licensed, independently selected upright PA reference anatomy and establish how the native lung/base is supported by the adjoining diaphragm, ribs and abdominal soft tissue. Any anatomy candidate must stay connected to the same patient and ray geometry; don't drag a silhouette on the image or tune the window to hide it. Keep the fixed-model inspiration assessment and production unchanged.
