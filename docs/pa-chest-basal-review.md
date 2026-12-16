# PA chest: distinguishing inferior field size from diaphragm appearance

Offline evidence only; no new patient geometry, breathing mode, image processing, or release. Baseline `f21705d42898bebf3adaa84f6f693fbcda01e23f` uses the same posed frontal chest source for the patient and acquisition. The atlas lung layers have a fixed shape. This study does not estimate inspiratory effort or diagnose an elevated diaphragm.

## Controlled comparison

With the registered frontal pack prepared, run:

```sh
node --import tsx scripts/review-pa-chest-bases.ts /tmp/pa-bases
```

The optional output prefix writes full and tight display-oriented PGM exposures. Open alongside `public/clinical-reference/chest-pa-normal.jpg`, [the PA radiograph by Mikael Häggström, CC0](https://commons.wikimedia.org/wiki/File:Normal_posteroanterior_(PA)_chest_radiograph_(X-ray).jpg). It is a single normal clinical example, not a template or a distribution of normal measurements. Do not compare absolute coordinates or copy its anatomy into the model. The synthetic case uses a neutral projected pose, 350 × 430 mm detector, 180 cm SID, 125 kVp, 2 mAs, grid, fixed seed and no quantum noise. The narrower field is the reproducible test case, not a universal technique setting.

| Projected source silhouette | Patient right | Patient left |
| --- | ---: | ---: |
| Superior extreme, row mm | 48.02 | 49.38 |
| Lowest silhouette at a detector sample column, row mm | 336.45 | 335.73 |
| Full field below lowest silhouette, mm | 93.55 | 94.27 |
| Narrow field below lowest silhouette, mm | 6.55 | 7.27 |

The rasterizer illuminated 99,225 common pixels in the narrower field, with **zero change in primary attenuation line integral** at every common pixel. This does not claim tone scale or scatter is invariant to collimation. The low exterior tip of the silhouette is not the top of the visible dome; the two identify different things.

Visual inspection of the PA pair shows that reducing inferior field removes a large portion of the imaged abdomen but leaves the conspicuously rounded, high-appearing basal density transitions within the chest. Compared with the separate clinical PA example, the right-sided transition in the model appears more superior relative to the lateral basal tip and the lower lung looks less open. Bone/vascular overlap and the image model contribute to how the edge reads. The clinical image was not taken from this atlas patient or acquired under the fixed simulated conditions. The comparison does not establish that the anatomical diaphragm alone is wrong or that a specific displacement is appropriate.

## Implication

Keep the field and anatomical issues separate. More restrictive collimation addresses unnecessary imaged abdomen but is not a substitute for depicting an appropriate inspiration state. A future source-backed change needs a matched lung/diaphragm/rib/abdominal interface from the same anatomical scene, passed through the same pose and acquisition; do not move the diaphragm layer alone or paste a corrected contour into the display. Compare the projected lower-lung boundary at fixed field/technique and check thoracic continuity and visible patient–radiograph agreement before enabling a new runtime anatomy.

Compressed frontal pack SHA-256 `47808034e6ff27b0317f14c7d39f8ef06a0bac7e2e261f933b989ea2e6c62ff8`; committed CC0 reference JPEG SHA-256 `4cbbcf805291db949e4ff085ca3c7258b2823de21b2857ae684e6c91ff9a38a4`.
