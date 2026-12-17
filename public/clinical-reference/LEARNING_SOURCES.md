# Source authenticity and scope

Bucky Lab 2.0 uses real published radiographs and CT images for anatomy, pathology and image critique. Real equipment photography shows the X-ray room for physics and room-layout learning. No fake anatomy is presented as an acquired X-ray.

- Components of projectional radiography: public-domain U.S. Navy photograph annotated by Mikael Häggström (CC0); the source photograph describes the projectional imaging components, not a controlled experiment.
- Hospital Radiology Room Philips DigitalDiagnost Digital Radiography System: Ptrump16 (CC BY-SA 4.0). Unmodified.
- X-ray Room: Rtstudents (CC BY-SA 3.0). Unmodified.
- Original PA chest for exposure and image critique: Mikael Häggström (CC0).
- Pathology cases retain their original file and original credit in `public/pathology/README.md`.

Source pages, SHA-1s and filenames for the three real equipment photographs are in `src/core/learning-photo-sources.json`. Checksummed downloads are handled by `scripts/prepare-learning-photos.mjs`.

**Exposure comparison**: the illustrative paired image is derived from the real PA chest using deterministic digitally added Gaussian noise in `scripts/create-exposure-demonstrations.py`. Its purpose is qualitative: it does not recreate acquisition mAs, tube current, radiation dose, realistic detector MTF/NNPS or the effect of changing kVp. Both panels come from one source radiograph; no patient re-exposure occurred.

**Quality of learning overlays**: annotations on chest radiographs are approximate educational pointers. They are not radiologist-reviewed segmentation contours or a diagnostic result. Pathology reference case images themselves are shown unchanged.

**Projections outstanding**: radiographic positioning photographs for most of the 38 defined projections are still not available. Some older simplified vector figures in Examination Reference remain explicitly marked unverified and should not be treated as correct positioning instruction. All eight top-level Learning areas have more realistic visual examples after this update.

**PA breathing comparison**: Valeria Santibanez et al., “Dynamic Digital Radiography Pulmonary Function Testing: A Machine Learning Lung Study Alternative”, CHEST Pulmonary (2024), [Fig. 3E](https://pmc.ncbi.nlm.nih.gov/articles/PMC13418388/#fig3), doi:10.1016/j.chpulm.2024.100052, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Both frames are from the same normal-physiology PA sequence. Each is cropped from the [original publisher figure](https://ars.els-cdn.com/content/image/1-s2.0-S2949789224000187-gr3_lrg.jpg) and saved as PNG without retouching; the dashed blue reference is original. The source JPEG SHA-256 is `7f85261a65d6ede3e29933105bbea60bd5f67f01f3750a7d4c72ca8674717787`. Pixel boxes (left, top, right, bottom; right/bottom exclusive): expiration `203,2760,640,3200`, inspiration `655,2760,1092,3200`. These frames illustrate breathing only after learners see the simulated beam-edge example. They are not a repeat-exposure rule or an inspiration score.
