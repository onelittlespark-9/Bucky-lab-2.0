# Scan-derived anatomy and provenance gate

The current atlas is not a single segmented clinical case. The source ligament
layer is CC BY-SA 4.0 atlas geometry, not a validated patient-specific ligament
segmentation. The synthetic envelope, adipose-equivalent material, pulmonary
vessels and cortical approximations must retain their existing disclosures.

## Acquisition sources
- TotalSegmentator body (skin and body) and total (bones and organs):
  https://github.com/wasserth/TotalSegmentator. The tissue_types task is listed
  separately under licence-required models; check redistribution rights before use.
- SKM-TEA MRI annotations for patellar/femoral/tibial cartilage and meniscus:
  https://github.com/StanfordMIMI/skm-tea/blob/main/DATASET.md. Verify data
  agreement and redistribution permissions before incorporating any assets.
- Fat pads, tendons, sinus and bowel gas require reviewed labels from suitable
  registered CT or MRI. Do not identify all low-HU tissue as an anatomical fat pad,
  or all low-HU air as sinus/bowel gas.
- Source anatomy meshes must not be merged with an independently posed scan
  merely because their dimensions match.

## Import
Install nibabel, numpy and scikit-image in a preprocessing environment.
Run python scripts/import-reviewed-segmentations.py manifest.json output-directory.
The manifest keys are case_id, source, licence, redistribution_reviewed (true),
scan (relative NIfTI path), and masks (array of name, material, path and optional
positive integer label, default 1). Never commit identifying scan metadata.

## Acceptance
Each scan-derived region requires original de-identified scan identifier, affine,
source licence, mask hashes, named structure labels, reviewed registration, and
evidence that the same transformed geometry drives positioning and attenuation.
The importer exports named surfaces for review, not a production clinical
validation certificate. Keep existing synthetic assets until a replacement meets
these requirements.
