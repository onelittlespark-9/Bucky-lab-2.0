# AP shoulder: project the model joint, keep arm rotation on hold

The previous guide used the midpoint of a generic rectangle. On the neutral
240 × 300 mm receptor that point is (120, 150) mm, while the source's
glenohumeral capsule surface centroid projects to (131.85, 176.97) mm at
110 cm SID and zero tube angle. A centred test field used to report no
centring error. It now reports the actual 11.9 mm horizontal and 27.0 mm
vertical displacements from the model joint. The new opt-in tube's-eye cross follows the
same posed geometry as the exposure. After an independent manual review,
the field-centre offset uses that same projected point. The cross is not
the palpated coracoid, and the dashed coverage rectangle remains approximate.
The exposure, anatomy, rotation and field controls do not change. Use the
[clinical positioning reference](https://pmc.ncbi.nlm.nih.gov/articles/PMC6917377/)
for actual anatomical criteria. In paired mobile Chromium captures at
0° and 20°, the room and acquired canvas pixels match the previous build
byte for byte. Both Chromium and WebKit at 390 and 1280 px verify the setup
mark, motion and post-review readout.

## Why the arm still cannot rotate independently

The previous trial displaced the distal skin but effectively left tissue
near the shoulder still. In the pinned atlas, the four cuff muscle layers
and joint capsule have identifiable nearby points on the humerus and
scapula. Tissue labels 2457–2460 come from [FIPAT TA2, Part 2](https://fipat.library.dal.ca/wp-content/uploads/2020/09/FIPAT-TA2-Part-2.pdf).
This screen finds the nearest **triangle** point on each bone in the
neutral pose. Keep samples within 2.5 mm of one bone and over 1 mm
closer to that bone than to the other. The samples are geometric pairs
in the supplied source, not separately segmented tendon insertions.

With the distal-only pose, 61 static skin samples at 2° intervals had no
detected outer skin–bone triangle contacts. Absolute signed volume change
stayed below 0.007%. Nevertheless, at ±60° the 95th-percentile increase
in distance to the **same corresponding** humeral points was 22–28 mm
across all five labelled tissues, while the scapular-side samples stayed
still. Reject the exterior-only pose: an intact outline does not show
that soft-tissue attachments survived. These figures are simulator geometry
checks, not clinical limits. They do not prove continuous clearance or
validate native tubercle silhouettes.

Reproduce with `OPENBLAS_NUM_THREADS=1 python scripts/review-shoulder-attachment-path.py`
after the build, using NumPy and VTK. The app does not offer this trial pose.
A subsequent candidate needs fitted tissue motion anchored on both sides,
an in-between pose screen, stable scapula and shared skin, and source-checked
greater/lesser tubercle profiles in matched room and detector geometry.
