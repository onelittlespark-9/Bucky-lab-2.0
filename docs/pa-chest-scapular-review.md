# PA chest: modelled scapular overlap in independent review

The default registered PA pose has visible shoulder blades over the
upper lung fields. At 180 cm SID, with the standard neutral posture
and full receptor field, the measured same-side projection is:

| Patient side | Lung silhouette samples | Lung samples behind the scapula in projection |
| --- | ---: | ---: |
| Left | 28,718 | 7,260 (25.3%) |
| Right | 30,800 | 7,108 (23.1%) |

The atlas does not have an independently adjustable shoulder girdle.
Turning the whole torso shifts the balance instead of clearing both
sides. In a checked example at 25° rotation, 150 cm SID and 7° tube
angulation, the left sample count fell to 1,372 while the right rose
to 12,509. Tight cropping can hide the overlap by cropping lung.
Neither should be presented as a successful scapular correction.

An opt-in overlay appears only after submission of an independent
manual PA review of the registered pack. It uses the posed source
scapulae (TA2 1143) and lung silhouettes, actual focal spot, receptor
sample centres and captured mask. The clinical orientation flips the
overlay and image together and retains anatomical side labels. No
percentage is reported for an incomplete lung. The ray buffers and
radiograph remain untouched, and preset/assisted attempts and other
projections do not receive this evidence.

The projected intersection is not a measured area of impaired image
visibility or a reason to repeat. Compare the unmarked exposure with
the existing CC0 PA chest radiograph, and see the [Royal College of
Radiologists' PA anatomical criteria](https://www.rcr.ac.uk/career-development/audit-quality-improvement/auditlive-radiology-templates/adapted-anatomical-image-criteria-for-pa-chest-radiography/).
No clinical thresholds, new anatomy or clinical qualification have
been added. Real scapular clearance needs a source-matched shoulder
pose and independently verified contact with the rib cage.

Run the source comparison with `node --import tsx scripts/validate-pa-chest-field.ts`
and the built exposure/review test with `node scripts/validate-xray-browser.mjs`
in Chromium and WebKit.
