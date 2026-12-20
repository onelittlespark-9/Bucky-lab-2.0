# Bucky Lab 2.0 completion workflow

The baseline is the published Radiography app at `ca2212a9b5`, with the
[repository roadmap (issue #1)](https://github.com/onelittlespark-9/Bucky-lab-2.0/issues/1) as the historical backlog.
This plan implements the latest X-ray and Learning scope without reviving CT in
the X-ray room. CT teaching, CT data work and other modalities are separate
tracks. No clinical-use or dosimetry claim is implied.

## How a batch moves

1. Pick one measurable acceptance criterion below. Reproduce it in the released
   baseline, identify the limiting anatomy or renderer, and save the view, pose,
   detector, field, kVp, mAs, SID, grid and seed for any comparison.
2. Implement the smallest fix in the right draft branch. Use licensed, versioned
   sources; validate attribution and no patient identifiers. Do not replace the
   positioned anatomy with an unrelated CT image, volume or reference picture.
3. Validate geometry and exposures; run the offline/build gates and applicable
   mobile Chromium/WebKit checks. Review matched images, not only an image
   histogram or a nonblank test. Keep failures and known limits visible.
4. Record the exact commit, tests, remaining risks and evidence. Keep draft,
   validated, approved-to-ship and live outcomes distinct. Do not merge or deploy
   without explicit approval for that release.
5. Once a substantive milestone passes, send one concise update with evidence
   and the next batch. Continue with the next independent batch when blocked;
   report a material blocker rather than repeatedly retuning it.

## Ordered backlog and definitions of done

| ID | Scope and status | Acceptance for completion |
| --- | --- | --- |
| R0 | Release baseline and per-projection ledger. Existing functional coverage is not realism approval. | Every selectable projection is in the ledger; independent positioning-only cases cannot be promoted on nonblank output. Artifacts identify the app/review revision. The actual main-branch production workflow and live release agree. |
| A1 | Skin and visible patient surface. Display lighting is live; finer stationary 3D edge sampling is verified in draft #38. Source shape, skin-to-bone fit and cross-region smoothness remain open. | No distracting facets, texture blocks, seams or skin/mesh clipping on supported AP, oblique and lateral positions at phone and desktop zooms; natural contours and anatomical landmarks still visible. A shading-only edit leaves exposures identical; a geometry edit uses the same registered posed mesh in both display and projection and passes containment/clearance and matched X-ray checks. |
| A2 | One shared articulated patient. Raised-arm lateral chest and linked elbow articulation remain research in PR #32. | Source and licence pinning, bone-count and laterality inventory toward the 206-bone adult target, no duplicated or unmapped joints, and common position/pose transforms in room, tube’s-eye and detector. Use contact, collision and containment tests at neutral, intermediate and final angles plus real projection positioning poses. Qualify male and female source coverage where supported; do not substitute one for the other. |
| R1 | Chest: PA erect, AP, lateral erect. PA/AP have a registered baseline and show the complete shared exterior in the 3D room; lateral is positioning-only. | Correct displayed laterality; lung markings extend plausibly, both apices/costophrenic regions stay visible when appropriately centred, mediastinal and cardiac boundaries are distinct, and diaphragm, retrocardiac and posterior detail are visible in the appropriate views. Raised arms and patient motion affect the actual lateral exposure. Compare against permitted projection-specific references and document mismatches. |
| R2 | Abdomen, pelvis and spine. Registered region sources are a baseline; odontoid and AP pelvis are positioning-only in draft #38. AP pelvis has an inferior source coverage gap. | Appropriate abdominal soft-tissue/gas and psoas visibility, pelvis symmetry, sacral and hip joint visibility, spine coverage and projection-specific bony landmarks. An open-mouth view requires jaw alignment and an unobscured odontoid rather than a generic neck image. |
| R3 | Upper limb, lower limb and facial bones. Existing views render; individual clinical-style fidelity remains open. | Per view verify joint profile, overlap, cortical/trabecular detail, soft-tissue outline, positioning, rotation response, centring, markers and plausible collimation. Include hand/wrist, forearm/elbow, shoulder/humerus, hip/femur, knee/tibia-fibula, ankle/foot and facial views. Check only clinically meaningful visible landmarks for each projection. |
| R4 | Room/physics/technique. The drag controls are live; draft #82 starts with a small lit square and makes its whole interior draggable. Remaining physics and release work are open. | Runtime controls move the actual ray/detector, light and acquisition together; lamp is visual only. A new exam starts with a small lit square without a setup tap in draft #82; manually closing a jaw blocks exposure. kVp and mAs are visible and editable, altering exposure in the expected directions; preset mA only appears under Advanced. Verify mAs/quantum noise, kVp/contrast, SID, grid and DAP units and plausible educational ranges. Check keyboard, touch, responsiveness, memory/performance, recovery and safe exposure gating. |
| T1 | Adapted hip: independent trolley geometry and central-ray obstruction feedback tested in draft #38; no adapted exposure. | Supine patient on a movable and angle-adjustable trolley; horizontal-beam lateral hip with separate receptor placement/orientation. Table and patient moves update the same pose and registration used in the resulting exposure. Confirm adapted positioning and limitations against permitted guidance and validate appropriate lateral hip landmarks/contact. |
| T2 | Standing and seated upright-Bucky Garth geometry tested in draft #38; a true axial remains separate and open. | Keep the requested true axial shoulder distinct from apical oblique Garth. The 45° caudal vertical-Bucky adaptation is a seated or standing Garth setup, subject to the geometry and image checks below; a tabletop Wallace setup is separate. Further adapted views enter the ledger only once defined. |
| L1 | Learner workflow and exam links. Four image-review cases in draft #38, including a matched AP abdomen field correction with first-attempt scoring; further coverage is open. | Separate Anatomy, Pathology, Positioning, Exposure/Physics and Room Setup. For each worked item provide teaching explanation, projection-specific examples, and an independent test with feedback; avoid curriculum-facing copy. For PLATECAANN require a judgement before reveal; rotate scenarios, show evidence/corrections and compare to a worked answer. |
| L2 | Detailed practice imagery and reviews. | Original/licensed positioning and collimation examples, simulated and acquired images clearly labelled, normal-versus-pathology comparisons (including bullous change), a visual MSP example and why it matters. Overlays only after acquisition/review and registered to the actual image, not general anatomy stickers. Layer physics from fundamentals through modality introductions without joining CT to X-ray acquisition. |
| S1 | Provenance, safety and release readiness. | Review attribution for all newly shipped assets, no protected data in public static paths, validate access boundary and privacy/security claims, pass required hosted workflows, then verify live revision and representative mobile exposures after approved release. Keep the separate Cloudflare automatic check distinguishable from the authoritative production deploy. |

The release ledger is `radiography-realism-coverage.json`.
Run `node --import tsx scripts/validate-radiography-realism-coverage.ts`
to check coverage against the application catalogue and print the current
qualification summary. An optional `--require-reviewed` run is the explicit
all-projection realism gate, not the normal functional build check.

## Learner evidence and unresolved anatomy

The [AP abdomen field-review notes](https://github.com/onelittlespark-9/Bucky-lab-2.0/blob/d928a8c7a63a6cafcab3a91bd776c49dbdd62185/docs/abdomen-learning-field-review.md)
document a prompt-first image assessment with matched simulated acquisitions
and a detector-space evidence overlay revealed after submission. AP pelvis
was not used for a rotation lesson: the current inferior source boundary
intersects the pelvic and femoral anatomy. A complete pelvis and proximal
femoral source is required before teaching comparative foraminal coverage
from this reconstruction. In held commit [900f6f8](https://github.com/onelittlespark-9/Bucky-lab-2.0/commit/900f6f8b05e2aa452e53c5efbf57bf393e130868), AP pelvis is explicitly positioning-only. The same commit documents two offline source comparisons and smoother 3D display sampling across regional rooms without changing X-ray acquisition. Neither implements a complete articulated patient; production was not changed.

[Local AP pelvis comparison](https://github.com/onelittlespark-9/Bucky-lab-2.0/blob/205411001f1e9eb7070cd4729f57d50f2df5a761/docs/pelvis-shared-preview.md) now traces a smoother, closed envelope from the native body surface and tests a transmitted scatter estimate against the baseline. In matched mobile exposures the sacral openings, obturator foramina and femoral outlines are clearer without changing primary attenuation or pose. The pubic joint and fine cortical-to-medullary structure still differ from the acquired comparison. This is local review evidence only: do not enable the candidate in the catalogue or alter its positioning-only classification.

[AP and lateral knee surface evidence](https://github.com/onelittlespark-9/Bucky-lab-2.0/blob/81f7af8fd1c6d2a68447d6b9a6b59ba5be7f2353/docs/knee-shared-surface-review.md): the draft replaces visible grid steps in the shared patient surface, not its colour alone. The same envelope changes attenuation in the actual X-ray. Neutral AP and 0°/25° lateral browser views were compared; ankle and tibia/fibula controls stayed unchanged. The synthetic skin, extreme-angle fit, kinematics, contact and clinical-style cortical/trabecular review remain open. The knee entries are still functional baselines only.

[AP and lateral tibia/fibula evidence](https://github.com/onelittlespark-9/Bucky-lab-2.0/blob/265cacc7296d1080c9402c98f05fd4094a2a468a/docs/lower-leg-shared-surface-review.md): the same synthetic shared skin now produces smoother contours before and after exposure. The long lower leg remains in front of the receptor in all four checked poses, with both tibial/fibular ends on the unchanged detector. Neighbouring knee and ankle views are unchanged in the comparison. Do not confuse source landmark coverage with clinical comparative realism or integrated knee/ankle articulation.

[Foot DP, oblique and lateral surface evidence](https://github.com/onelittlespark-9/Bucky-lab-2.0/blob/94c0266cb9dde4e296378cf41fb7bcbf4d3a4d73/docs/foot-shared-surface-review.md): the draft replaces the visibly stepped foot outline with an interpolated shared skin. Its calf support is limited to the source's superior axis, away from the heel and digits. Tested bone coverage and open sampled toe gaps are retained; the larger proximal source fork, visual texture, clinical positioning and fine bone detail remain unresolved. No change in qualification.

Draft surface comparisons now cover [Hand PA and oblique](https://github.com/onelittlespark-9/Bucky-lab-2.0/blob/f3bc304a7403f8c6bc18995193b1dc9dabe95d61/docs/hand-shared-surface-review.md), [Wrist PA and lateral](https://github.com/onelittlespark-9/Bucky-lab-2.0/blob/e0dede2381412e8a29ec16ac02ce4ef0b3bf12a2/docs/wrist-shared-surface-review.md), and [Forearm AP and lateral](https://github.com/onelittlespark-9/Bucky-lab-2.0/blob/611c3d83b8a22949a2b688a42c8bbfa761fd5d8e/docs/forearm-shared-surface-review.md). These advances retain the same anatomy in positioning and exposure. They do not qualify full-body proportions, joint kinematics, or comparative radiograph realism. Treat the RadRegistry [positioning simulator](https://www.radregistryprep.com/simulator) as a visual benchmark for the entire patient. Review the shared room and tube's-eye renderer across torso, limbs and head; do not confuse better lighting with fixing source silhouettes or use a preview-only substitute model.

## Source-checked implementation notes

### R1: PA/AP chest exterior

The pinned PA/AP chest pack already had a closed native exterior; the 3D
room drew only a central slice. Draft #38 uses that complete posed source
in 3D and adds a full-patient camera fit while keeping chest focus and
the same acquisition. Both frontal tube-eye and exposure canvases and the
lateral-room control are byte-identical. This restores visible context;
skin realism, articulation and comparative radiograph validation remain
open. See [the exterior review](https://github.com/onelittlespark-9/Bucky-lab-2.0/blob/258bdb53c2ea0b98ee22130ad1cd002fb90c1a97/docs/frontal-chest-full-exterior.md).

A detector-only update also restores separation of existing lung markings,
central soft tissue and diaphragms in the registered PA/AP exposures.
Geometry, primary attenuation and field masks remain exact. Lateral and
unrelated controls remain unchanged. This is not comparative clinical
qualification. See [the detector review](https://github.com/onelittlespark-9/Bucky-lab-2.0/blob/d0aac059d62f3114f637dfe027e9be8dc082defc/docs/frontal-chest-detector-review.md).

### A1: correct the shared skin lighting

The optical normal pass had indexed neighbouring XYZ triples incorrectly,
causing false bumpy patches. The fix reduces visible grain while holding
the skin silhouette, source position, rays and radiographs fixed. Matched
mobile and desktop comparisons include both lateral spines, abdomen AP,
chest PA and hip AP. The rigid lateral-spine arm pose remains unqualified;
the workspace no longer presents the visible scan pose as an arm setup
to copy. See [the skin and arm review](https://github.com/onelittlespark-9/Bucky-lab-2.0/blob/1e88dcfd617b2159c8954a30ca0b61024c3c4d51/docs/connected-skin-lighting-review.md).

### A1/R2: registered 3D skin depth

The contextual 3D skin for eight abdomen, pelvis and spine views now
uses the same anterior/posterior axis as the existing tube's-eye and
acquisition anatomy. This corrects the full exterior that appeared
partly through or behind the table. Across five registered windows the
median optical depth discrepancy fell from 37–156 mm to 0.92–1.68 mm.
Tube-eye, internal anatomy and permitted exposures stay unchanged.
Lateral support clearance, articulation and clinical comparison remain
open. See [the signed-depth review](https://github.com/onelittlespark-9/Bucky-lab-2.0/blob/c0708c16fb94a364789ded90bf18a40e97d54e89/docs/density-room-depth-registration.md).

### R2: shared support for the rigid lateral spine

The lumbar and thoracic lateral patient now clears the finite tabletop
and detector. The same correction reaches the skin, bones and density
rays; the prior exposure dropped tissue behind the detector. Mobile and
desktop room/exposure comparisons and unchanged neighbouring views are
recorded in [the lateral support review](https://github.com/onelittlespark-9/Bucky-lab-2.0/blob/ed29decf4b36622572eeecc24657659a4f44dc7f/docs/rigid-lateral-spine-support.md).
The images still need vertebral contrast and comparative positioning
review. No projection status was promoted.

The paired detector check now improves contrast in the existing supported
lumbar and thoracic lateral views, with shared patient and primary rays
unchanged. The source-anchored L2–L4 and T5–T7 sample windows retain more
signal variation. The clinical posture and disc visibility remain
unqualified. See [the detector review](https://github.com/onelittlespark-9/Bucky-lab-2.0/blob/baff0b065235f31509de30bbeedd9946bdf72f93/docs/lateral-spine-detector-review.md).

### R2: AP abdomen field fidelity

The supine AP guide uses the acquisition pose and the source bounds of both
kidneys and the bladder to distinguish collimator cut-off from a landmark
outside the receptor. It also identifies the inferior source limitation:
the pubic symphysis is not verified. The learner receives these checks only
with the guide enabled or after independent manual review. Matched
abdomen and pelvis normal acquisitions are unchanged. See
[the registered field review](https://github.com/onelittlespark-9/Bucky-lab-2.0/blob/f8c265d4d3bcbd2b01e13358c1c4b3074370634e/docs/abdomen-registered-landmark-guide.md).

The registered AP supine abdomen also retains much more detector contrast
between the central bony column and the lateral soft-tissue/gas window.
An improved scatter approximation removes the bright field-edge bands;
the primary rays and both positioning views are unchanged. The sampled
grey-level separation increased from 12 to 74/255. Clinical visibility
and source completeness remain open. See [the matched detector review](https://github.com/onelittlespark-9/Bucky-lab-2.0/blob/9655b78f4192510407632703d6882eea107f08b7/docs/abdomen-detector-review.md).

### T1: cross-table lateral hip

Use the simulated Danelius–Miller scenario as the first adapted view.
The patient remains supine on the adjustable trolley; the unaffected leg
can be supported out of the intended ray path. Model the source and receptor
as independent equipment. Use a horizontal central ray and a vertical
receptor oriented along the femoral neck. Moving or tilting the trolley must
carry the same patient geometry into the exposure calculation without
implicitly moving the tube or receptor. Do not make rotation of the injured
leg an acceptance condition for the trauma scenario.

Test both sides, correct and intentionally misaligned equipment, and touch
controls. In the aligned result check the acetabulum, femoral head and neck
with appropriate separation; the unaligned result should show the expected
coverage or overlap change. The held exercise has independent equipment
and a visible registered optical preview. Its centred example is not clear:
the central ray crosses the opposite registered femur on both sides despite
four zero alignment errors. The app separately detects a crossing of the
adjustable trolley deck, or withholds the check if the beam misses the panel.
This is a centre-ray check, not full-field clearance. The native lower-leg
review rejects a fixed knee hinge because of bone overlap, so exposure and
assessment remain disabled. See [implementation notes](https://github.com/onelittlespark-9/Bucky-lab-2.0/blob/017ae08972fa89544aefe6971e19f894b65db782/docs/adapted-horizontal-beam-hip.md).
The model's optical detector preview now also uses smooth connected normals
and finer display sampling. It retains the same source geometry and
obstruction feedback; matched standard AP hip exposures are unchanged.
See [the optical comparison](https://github.com/onelittlespark-9/Bucky-lab-2.0/blob/c104e7a674ed2063c6707b8681fbe999ae1d6064/docs/adapted-hip-skin-optics.md).
[University of Missouri clinical preceptor guide](https://umsystem.pressbooks.pub/proceduresrev/chapter/hip/).

### T2: true axial, upright Garth and seated options

Clark’s *Positioning in Radiography*, 13th ed., chapter 3, figures 3.8–3.9,
distinguishes the apical oblique Garth view from the true axial and from
Wallace. In the **vertical-Bucky Garth** variant the detector stays upright.
The tube is angled 45° caudally and the patient is positioned with about
45° posterior obliquity toward the examined side. This supports both standing
and backless-chair seated versions. The glenohumeral joint belongs at the
receptor centre. Do not copy the tube angle onto the Bucky or label the
result as a true axial.

If implementing **seated Wallace**, use the separate flat tabletop receptor
behind the shoulder and the 30° ray from vertical described for that
projection. A flat detector alone does not identify Wallace: Clark’s also
mentions a tabletop Garth variant. Keep the selected protocol, posture,
detector plane and ray orientation explicit. Verify both sides, glenohumeral
coverage and relative overlap; require the visible positioning and actual
acquisition geometry to agree. Draft #38 now provides the standing and
backless-chair Garth exercise with independent patient, tube and receptor
controls and measured beam intersection. It is a positioning schematic,
not a qualified anatomical exposure. See [implementation notes](https://github.com/onelittlespark-9/Bucky-lab-2.0/blob/952bf7d149dbe53c410aadab783590bbc3412969/docs/adapted-garth-shoulder.md).
The local [NNUH seated modified axial](https://www.nnuh.nhs.uk/publication/download/justification-criteria-technique-guide-for-plain-radiological-examinations-version-8/#page=53)
uses a separate elbow-contact cassette and compound tube angle; do not
blend it with seated upright-Bucky Garth. Neither a true axial nor an
adapted shoulder exposure has been released.
[Clark’s chapter text](https://studylib.net/doc/27805795/clarks-positioning-in-radiography-13e).

### A2 / R1: independent shoulder-motion cross-check

The [Utah active-elevation dataset](https://doi.org/10.5281/zenodo.7542069)
remains the primary measured benchmark. For the unmeasured clavicle,
[Geneva Roboshoulder v4](https://doi.org/10.5281/zenodo.21102041), CC BY 4.0,
provides synchronized thorax, clavicle, scapula and humerus tracking during
robot-driven elevation. It is a secondary cadaveric mechanics check, not
active elevation or a clinical chest pose.

Inspect the [native flexion CSV and landmark archive listing](https://zenodo.org/records/21102041/preview/RS001_L.zip?include_deleted=0);
check units, angle order, anatomical bases, side and coverage before
comparison. Use measured humeral elevation and the same 45° baseline where
bracketed. Retain bone clearance, skin containment, detector contact and
matched lateral-image gates. Do not copy the separately licensed toolbox,
republish source data, or replace the X-ray patient with a reference volume.

[Whole-body source audit](whole-body-source-review.md): the original atlas skin has recoverable continuity but fails a direct registration and attenuation check. Keep original skin and internal anatomy together in a local candidate before any routing.

[Native femur research checkpoint](https://github.com/onelittlespark-9/Bucky-lab-2.0/blob/ec5ee0899ed6a3c4039d94dd1535ea729460d196/docs/native-skin-femur-proof.md): a bounded same-version skin/skeleton prototype contains both femora, retains the gap between legs and drives the optical and radiograph generators with the same smoothed surface. Artificial caps, very high triangle count, incomplete adjacent tissue and no articulation keep it out of the app. Independent runtime geometry confirms both current standard femur views extend beyond the 430 mm detector as a single field. Plan separate overlapping hip-end and knee-end fields before claiming complete coverage. No readiness tier changed.

[Two-field femur draft](https://github.com/onelittlespark-9/Bucky-lab-2.0/blob/4f5bb3398bfd2ab7c33ab344df4f10acc0d8df9f/docs/femur-two-field-review.md): AP and lateral now keep the 35 × 43 cm detector and acquire the hip and knee ends separately. The smoothed shared regional surface remains in front of the receptor, and both images carry the same central 109 mm shaft band. Each can be saved only after its geometry target is covered; there is no exam credit or clinical image sign-off. The offline whole-body source remains a separate research path.

[Native skin connectivity and pelvis](https://github.com/onelittlespark-9/Bucky-lab-2.0/blob/23ba60ca3f0c6c686b6f659782641769fa355d02/docs/native-skin-connectivity-review.md): extending the earlier bounded femur test to the trunk localises the failure to a lower-face exterior connection. An offline shared pelvis window fits native hips, sacrum and L3; the draft AP pelvis remains positioning-only and unchanged. Anatomical air spaces, mesh size, support, coupled motion and clinical image comparison remain open.

[Compact native skin pelvic window](https://github.com/onelittlespark-9/Bucky-lab-2.0/blob/cc11255dd72cc88de5f98658d6204787838c06f1/docs/native-skin-pelvis-compaction.md): 302,326 triangles preserve same-source coverage, the two measured arm gaps, the measured thigh gap and the shared optical/acquisition contour across five rigid poses. The reduced surface still shows optical speckle. Keep this offline until display polish, actual mobile timing, pose and material checks are addressed; no readiness tier changed.

[Private compact skin lighting comparison](https://github.com/onelittlespark-9/Bucky-lab-2.0/blob/b83452973a2f1f0951a2271ce107e8a6d8f04e65/docs/native-skin-pelvis-shading.md): transferring the normal direction from the exact retained same-source mesh points reduces the speckle left by decimation. Matched depth buffers and actual X-rays are byte-identical, and the same normals shade the browser room and tube eye. The result does not add the pelvis mesh to the app or restore assessment. Real-phone performance, material contrast and articulation remain open.

[OM and OM30 shared facial skin](https://github.com/onelittlespark-9/Bucky-lab-2.0/blob/6b30666e3f00c83ef8ec4f7356b164a85d9b80f7/docs/facial-shared-surface-review.md): the original rough raster envelope is replaced by a finer closed facial surface. Both standard views use it in positioning and acquisition. The sample nasal entrances retain local clearance, but full nasal, oral, orbital and sinus material segmentation and reference image validation remain open. No readiness tier changed.

[OM and OM30 detector contrast](https://github.com/onelittlespark-9/Bucky-lab-2.0/blob/6babdb4a8fc80afce14a50835ba4593ad486ff7b/docs/facial-detector-contrast-review.md): only the two facial views use transmitted scatter. The same primary detector data now gives clearer midface contrast, and its shared anatomy and positioning render remain unchanged. A real OM reference still distinguishes the orbital floors and individual maxillary air spaces more clearly. No readiness tier changed.

[OM and OM30 centring and coverage](https://github.com/onelittlespark-9/Bucky-lab-2.0/blob/1974585801333d3e80afa74e2d74fd6435982be4/docs/facial-centring-guide-review.md): the model-derived lower orbital centring point is separate from the projected coverage box. It follows the positioned head, warns about off-receptor anatomy and is checked in an unassisted manual critique independently of rectangular coverage. No acquisition defaults or readiness tier changed.

[OM and OM30 head clearance](https://github.com/onelittlespark-9/Bucky-lab-2.0/blob/b956456d7d763e05052d41edd3f209a149a4fc4b/docs/facial-receptor-clearance-review.md): independent safe movement toward/away from the Bucky changes the same posed model and actual exposure. The draft shows separate nose and chin gaps. The current synthetic geometry still leaves the nose 44.7 mm away at the closest safe default tilt; no artificial fit or anatomical-baseline qualification. No readiness change.

### L1: Position Fix practice

Position Fix is a separate learning area that renders actual simulated
comparisons for lateral knee rotation and tube angle, lateral wrist
rotation and centring, and ankle mortise rotation and centring. It keeps
assisted learning separate from manual acquisition and its practice credit.
The examples and teaching/geometry limitations are recorded in
[the Position Fix review](https://github.com/onelittlespark-9/Bucky-lab-2.0/blob/654a029e1130fce46b030dcd196f5a6628100ff0/docs/position-fix-review.md).
No projection was promoted to clinical qualification.

[The lateral wrist centring comparison](https://github.com/onelittlespark-9/Bucky-lab-2.0/blob/cb3ae1dfc0efda2269be7e26ab8f37e0e0230f90/docs/position-fix-review.md#lateral-wrist-centring-measured-worked-comparison)
now tracks the field centre and a registered midcarpal region marker
on the live and worked frames. The model offset fell from 63.49 mm to
4.54 mm; all six original pairs retain exactly the same posed meshes,
attenuation, acquired pixels and fields. Both phone and desktop checks
passed. This is learner feedback, not a comparative clinical gate or
a validation of wrist rotation.

### A2: arm-source screening, 8 December

Sparse samples from the [NLM male radiological archive](https://data.lhncbc.nlm.nih.gov/public/Visible-Human/Male-Images/radiological/index.html)
and [female radiological archive](https://data.lhncbc.nlm.nih.gov/public/Visible-Human/Female-Images/radiological/index.html)
show the distal limbs in several frames, but the sides of the upper arms
are clipped in normal and male frozen CT frames near the thorax. Examples:
male normal and frozen 1500; female normal 1400 and 1500. Reject these as
complete arm attenuation sources. Subsequent arm data must not be patched
as an optical-only shell over one of these three CT series.

The [male](https://data.lhncbc.nlm.nih.gov/public/Visible-Human/Male-Images/PNG_format/index.html)
and [female optical sections](https://data.lhncbc.nlm.nih.gov/public/Visible-Human/Female-Images/PNG_format/index.html)
retain visible arm outlines in sampled sections across shoulder, upper
arm, forearm and hand (1300, 1400, 1500, 1600, 1700 and 1800). This is
a candidate source for segmentation from a consistent image stack,
not a drop-in CT substitute. Verify image-to-image offsets and complete
per-side structures before modelling attenuation; then require shared
motion and contact checks. No NLM assets were added to the app. Any
published derivation must follow the
[NLM attribution and non-endorsement terms](https://www.nlm.nih.gov/databases/download/terms_and_conditions.html).

An [offline upper-arm stack screen](vhp-arm-registration-screen.md)
confirmed three abrupt 12-pixel transverse steps also seen in held-out
arm windows, so the raw optical stack must not be meshed as-is.
The following pass verified lossless whole-frame placement in two local
blocks (91 and 71 consecutive slices); the blocks are not yet registered
to each other.
Checking every intervening plate found a real image-coverage break at
1505–1507; registration is now verified separately for 1340–1504 and
1508–1660, not across that break. The same-specimen CT bone donor also
lacks complete elbow ends. Both negative results are kept in the
source-screen notes and do not change the simulator.

The [female optical elbow-window check](vhf-elbow-envelope-review.md)
found two distinct, uninterrupted external contours across all 183
native plates in the measured window. It is a promising source for
joint segmentation, not a qualified joint or simulator change.

The [elbow articular-core pilot](vhf-elbow-articular-core-review.md)
then checked candidate humerus, radius and ulna profiles on four original
planes, with separate neighbouring-plate evidence for both arms.
Complete opposing surfaces, contact, density and motion are still
unverified; do not change projection qualification or ship the pilot.

### T1: Detector-panel trolley deck check

[Draft #44](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/44)
at `e8ba39b00a5334ca857d7d252838b0264eaa9f9b` adds a detector-view
overlay for finite focal-spot-to-panel rays that cross the modelled deck.
At the exact centred left and right examples, 1,684 of 72,000 sampled
sightlines hit the deck even though the central ray clears it. Independent
ray/box checks and the 390/1280 px browser flows passed, including adjacent
standard AP hip acquisition. This is equipment geometry only.
The adapted view is not one of the 38 exposure-catalogue entries, and
there is no change to the realism census. Opposite lower-leg articulation,
clinical matched image review, and the adapted projection's shared
attenuation and actual exposure remain unqualified.

The [same held draft](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/44)
at `8cadb72c701c34e07d623fd05481b48770f8464d` extends the finite-ray
check to the existing opposite femur mesh. A model pose at 800 mm
trolley height clears the central ray but still intersects 17,104
of 72,000 detector samples. Native mesh ray/triangle checks agree
with the projected overlay, including a detector-plane clip and both
hip sides. The separate toggle is reversible and does not alter the
patient or create an exposure. Opposite-limb articulation, complete
lower leg and clinical qualification remain open.

### T2: Separate supine inferosuperior axillary beam exercise

[Held draft #45](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/45)
at `f4ace5f5533e94997647cdfd5365bc929d212a66` adds a distinct adapted
exercise. Its tabletop plan shows a headward beam through the axilla
to the superior-side receptor, not the caudal beam of seated/standing
Garth. Both sides, independent tube and receptor controls, off-panel
guard, separate route and standard AP exposure control were verified
at 390/1280 px. The original drawings and virtual coordinates are
not an arm rig, positioning prescription or an axillary exposure.
The upright overhead-Bucky variation and a projection using actual
positioned anatomy are still open. The exposure catalogue and the
38-projection census do not change.

The upright detector option now has a qualified **geometry schematic**,
not an acquired projection: draft #45 at
`36456c0360bdd908676a00226926749ebf842f2a` adds the forward-lean
standing adaptation described by
[Vargas-Lara et al.](https://revistasccot.org/index.php/rccot/article/view/184).
The tube, vertical detector, trunk and distance controls are separate.
The original model demonstrates global magnification as the
shoulder-to-receptor gap changes. Both mobile and desktop browser
tests retain distinct routes to this view, Garth and the supine
axillary schematic, with no exposure or credit for any of them.
The paper's positioning photos were reviewed, not republished.
Its text does not specify a numeric tube angle; the schematic's
horizontal line is illustrative, not a novel protocol. Articulated
shoulder positioning and a matched generated X-ray remain open.

### L1: Matched PA chest lower-field review

[Draft #46](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/46)
at `fa0b1b69ea7adaea373a11b7e658e5c6b81ca02b` adds a fifth knowledge
check, about excessive inferior field rather than missed bases or
rotation. Both generated PA exposures use the same source and pose.
Only the lower beam edge moves, and both projected lung bounds are
retained. Learners answer before the matched comparison and a link to
a separate paired clinical breathing example appear. Both device
layouts and unchanged retained primary rays were verified. No change
to breathing geometry, clinical approval or the exposure census.

### R2: Alternate native AP pelvis source continuity

The [s1380 source screen](s1380-pelvic-source-screen.md) rejects a possible
inferior-coverage replacement. Two independently packaged resolutions
show the same tissue and bilateral femoral jump at the first hip-labelled
plane; the current archived browser CT matches the lower-resolution file
exactly. No stitching, asset, live routing or qualification change.

### R4: Positioning light and acquired field registration

[Draft #79](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/79)
uses detector sample centres throughout mesh and density exposure, correcting
a one-row/column error seen with odd-width or fractional jaw positions.
Actual exposures verified shifted and receptor-clipped fields for AP elbow,
AP supine abdomen and PA erect chest on both browser engines and both
layouts. The continuous room light geometry and anatomy are unchanged.
The PA lung guide now measures the same captured lower detector edge.
This is bounded detector evidence, not a clinical image review.

### L1: Lateral knee and wrist practice matches room support

[Draft #80](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/80)
uses the actual Radiography tabletop and detector clearance in Position Fix.
Combined limb translation and rotation had let the practice mesh intersect
equipment. The same corrected pose now drives the lesson reconstruction and
the revealed landmarks. Existing start/worked images and the Radiography
workspace remain unchanged; the projection census is still 38.

### R4: Recorded detector signal in review

[Draft #81](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/81)
uses the actual detector recording for a mean over exposed tissue pixels.
The former value ignored the grid. Real PA chest and AP supine abdomen
comparisons verify the grid and mAs response, and chest display brightness
does not affect the reading. The preset AP elbow also uses this readout.
Independent manual review opens the evidence only after submission.
This is an uncalibrated teaching quantity, not an exposure index or dose.


### R4: Ready-to-drag collimation

[Draft #82](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/82)
starts with a 64 × 64 mm lit square and shows the tube-eye controls without
a setup tap. The whole interior moves with one finger, while each edge
resizes the aperture independently. Closing a jaw still blocks exposure.
Exact Chromium, WebKit, build and hosted checks passed; it is not live.

### R3: Oblique foot centring and whole-foot bounds

[Draft #83](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/83) projects the
posed third metatarsal base and foot-bone bounds onto the actual receptor.
One matched case left the heel 8 mm beyond the receptor, although the
old generic target claimed full coverage. The guide now identifies that
repositioning, not a wider field, is needed. In a separate centred 70 mm
square exposure, the guide records 14.1% rectangular coverage only after
independent review. Both device sizes and both engines passed. DP and
lateral are unchanged. This is positioning evidence, not confirmation of
clinical joint-space appearance.


### R2: Upright lateral cervical detector clearance

[Draft #84](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/84) corrects
the lateral cervical depth registration. The old neutral surface reached
101 mm behind the upright detector; it now clears the housing by 4.5 mm.
The regional skin, wider source-matched exterior, bones and density rays
move together. The same field retained 46,371 changed primary ray samples,
with AP and positioning-only odontoid byte-identical in matched browser
controls. A native-source check covers 46 poses. Head/shoulder movement,
vertebral contrast and C7–T1 adequacy remain open; no projection status
or release changed.


### R2: Restore lateral cervical detector contrast

[Draft #85](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/85) includes
the exact #84 positioning prerequisite and restores contrast already present
in the registered upright lateral neck rays. The transmitted scatter route
does not alter the primary rays. Low-count display speckle is reduced by
averaging nearby measured samples; recorded counts remain intact. In actual
matched browser exposures, C4-area grey variation increases 6 to 20/255
with the room and tube’s-eye geometries unchanged from #84. AP and the
non-credit odontoid control are unchanged. The fixed source posture, C6
detail and C7–T1 adequacy are not qualified.

### R3: Shared upper-arm detector and table clearance

[Draft #86](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/86) fixes a physical overlap in the AP and
lateral Humerus workspace. The neutral lateral model previously reached
97.45 mm behind the detector top. One shared rigid depth correction now
prevents the overlap in the room, tube’s-eye view and acquisition. At
neutral AP nothing moves. The native humerus still fits the full receptor
at both neutral projections. This does not add shoulder or elbow
articulation and leaves the comparative qualification census unchanged.

### R2: Screen independent head and jaw movement for the odontoid view

[Draft #87](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/87) separates head pitch from lower-jaw
motion on the same atlas source while keeping the perpendicular beam and
cervical target fixed. The best no-added-sampled-overlap open-jaw model,
after a permitted common detector clearance correction, leaves 23/132
dens and 104/669 lateral-mass target samples obscured. No tested setup
cleared both regions. This rules out promoting the candidate by checking
only the mouth opening or equipment contact. The lab remains non-credit.
A registered oral opening and verified cranio-cervical fit are still needed.

### R4: Scroll around the ready-to-drag light field

[Draft #88](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/88) includes
exact #82. The blank detector area no longer claims touch; the lit field
and jaw targets still do. Native injected 390 px Chromium touch now scrolls
without moving the jaws when starting on blank detector space. A diagonal
drag within the starter preserves its 64 × 64 mm aperture, and all four edge
resizes, lamp controls and fully closed exposure lock remain in the browser
gate. WebKit and desktop have matched browser checks, not physical iPhone
verification. This is one held candidate with #82 already included.

### R3: Shared hand tabletop clearance

[Draft #89](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/89) fixes geometry that put the default oblique hand
9.56 mm into the tabletop despite clearing the detector housing. One shared
pose now clears both pieces of equipment and retains at least 5 mm of full
receptor margin for the default phalanges. Neutral PA is unchanged. Actual
projections change when support changes but matched field masks do not.
Source geometry and finger/wrist articulation are unchanged; neither
projection advances to comparative qualification.

### R3: Source-anchored hand and wrist tilt

[Draft #90](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/90) includes exact #89 and positions the shared hand/wrist
axis at the level of the native scaphoid and lunate, rather than at the
styloids. Tested range is −35° to +20° for the simulator only. At the old
−35° pose, 358 vertex and triangle-centre samples fell inside an opposing
bone. No sampled overlaps at any integer setting in the offered range;
retained adjacency and sampled skin enclosure. The neutral room and image
are unchanged relative to #89. Articulation of the individual carpals and
comparative clinical realism are still open.

### R1: Separate PA scapular overlap from collimation

[Draft #91](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/91) measures the projection of registered scapulae over
25.3% of the left and 23.1% of the right lung silhouette in the default PA.
The optional overlay is shown only after submitting independent manual
review. It cannot turn a cropped field into a pass. The acquired image
and positioning stay unchanged. Corrected shoulder protraction against
the chest wall, verified in the same patient and ray geometry, is still
needed; this is model evidence, not comparative qualification.

### R1: Screen a linked PA shoulder roll before shipping

[Draft #92](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/92) includes #91 and adds an offline geometry screen.
Of 84 bilateral settings, 17 cleared overlap without an increase in the
screened bone contacts, but none kept the original exterior and rib-near
patch. The closest-to-rib clear pose increased the distance proxy about
16 mm; both partly improved endpoints increased sternoclavicular contacts
along their paths. Do not promote the endpoint or tune projection only.
The next gate is a contact-constrained scapular slide with a matching
exterior. The app and qualification census did not change.

### R1: Rib-following PA shoulder roll still needs a native SC fit

[Draft #93](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/93) builds on #92 (#91 included).
Three native rib-following tracks tested 105 nonzero bilateral states. The
best retained partial endpoint reduces scapular overlap by roughly 28% per
side, but each sampled path fails at its first nonzero step at the left
clavicle–sternum interface. Seven later poses clear both projected lungs;
none passes the fit gates. Do not ship those endpoints or deform the old
skin around a failed bony path. Preserve the neutral app and verify a
native neutral joint fit before reopening PA motion. This does not change
the projection census or clinical comparison status.

### R3/L2: Show the ankle rotation effect

[Draft #94](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/94) measures the existing shared ankle pose rather than changing it. The worked Position Fix example reveals an amber segment at one native projected tibia–fibula overlap level: 10.62 mm near AP versus 5.17 mm worked, with a wrong-way turn increasing it to 11.44 mm. A clipped field has no readout. Separate actual AP and mortise images are distinct; compared with the existing adult references, the model still falls short on joint-space definition and cortical detail. This is a teaching addition, not a clinical threshold, new anatomy or qualification.

### R3: Recover ankle detail before image processing

[Draft #95](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/95) replaces the flat legacy scatter pedestal for AP and mortise with the existing transmitted scatter approximation. The same pose, field and primary rays restore some joint-level contrast and substantially separate the overlapping foot paths without adding texture. The lateral route is unchanged. No clinical qualification: the adult references still show finer cortex, trabeculae and more distinct joint contours. Position Fix uses the same mortise route; the rotation guide remains a separate draft (#94).

### R3: Distinguish AP shoulder patient yaw from humeral rotation

[Draft #96](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/96) corrects the control and independent review without moving the patient or changing the acquisition for a given setting. In an offline native source screen, the fixed shell intersects a twisting humerus and a medial-to-lateral blend intersects the scapula. A distal twist retains enclosure against the tested bone surfaces at 13 sample angles; verify continuous contact, skin integrity, attachments and projected tubercle/glenoid profiles before making arm rotation selectable. Chromium and WebKit exercise actual AP exposure at 390 and 1280 px. Matched room and radiograph pixels were unchanged. No anatomical or clinical promotion.

### R3: AP shoulder centring follows the posed joint

[Draft #97](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/97) includes #96. The projected source capsule centre is 11.9 mm lateral and 27.0 mm inferior to the previous generic midpoint at the matched neutral setup. A tube’s-eye hint and independent post-exposure readout use the same projected point; it is not a clinical palpable landmark or a replacement for the approximate coverage box. Both browser engines verified the set-up and actual exposure; pixels are unchanged. In a separate offline screen the distal twist had no detected exterior–bone contacts in 61 sampled poses, but at the endpoints increased the 95th-percentile gaps in the source cuff and capsule by 22–28 mm. Leave independent arm rotation out until the internal attachment path and tubercle profiles are qualified.

### R3: AP hip starts on either registered side

[Draft #98](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/98) adds a separate right AP hip start using the same bilateral atlas as the unchanged left. At 110 cm and neutral yaw, the native right-head estimate moves from −176.01 mm outside the 240 mm receptor to +25.87 mm relative to centre. The skin and bones translate together; images are not mirrored. Both browser engines exposed both sides and cleared the prior exposure on switching. Six selected-side/pose samples had no opposing femur contribution at the detector. Whole-patient yaw is not independent femoral rotation, and comparative neck/trochanter fidelity remains open. This is independent of the horizontal-beam practice and shoulder drafts.

### R3: Recover existing native AP hip outlines before display

[Draft #99](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/99) includes #98. The transmitted scatter approximation restores part of the visible femoral outline without changing primary rays or geometry. Median displayed edge separation improves from 15 to 20 grey levels on each side in the fixed sample; paired mobile and desktop exposures show unchanged setup and field. With the pelvis and tissue fixed, separate offline head/shaft-axis rotation changes 301–989 bone-outline samples at the tested angles. That is an isolated pose effect, not evidence for moving muscles, skin or the clinical trochanter profile. The runtime adds no motion or invented texture. Comparative anatomical fidelity remains open.

### Forearm joint-end coverage (held)

The [forearm review change](https://github.com/onelittlespark-9/Bucky-lab-2.0/blob/ad099cc965bbc9539f1f97296eff1b98e5662f54/docs/forearm-joint-end-review.md) distinguishes elbow and wrist clipping from a joint end beyond the receptor after independent AP or lateral review. A ~96% combined rectangle still loses actual rays at either end. The native epicondylar screen rejected the tested 90° fixed-axis elbow poses, so flexion is not exposed to learners. Comparative appearance and shared elbow capsule, muscle and skin movement remain open; census unchanged.

### Native thigh surface budget (offline)

[Held trial #101](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/101) reduces matched source thigh skin from 1.42–2.54 million to 100,000 triangles. It preserves the medial gap, both native femora, the silhouette and the shared acquisition across 18 rigid checks. Real anatomy through the artificial ends and articulated support are unresolved. No asset or runtime change; census unchanged.

### Garth upright Bucky coverage (held)

[Draft #102](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/102) builds on #77's independent chair height. The detector-face view separately shows the central ray and the finite projected bounds of the schematic joint: a 105 mm Bucky shift can clip those bounds without moving either the ray or the joint. No clinical coverage, exposure or credit; the seated tilted-receptor #78 is independent. The separate BodyParts3D IS-A and PART-OF published name lists did not identify a same-frame nasal/oral airway lumen adequate to close the unrelated native-skin leak while protecting anatomy. This is a source inventory limitation, not evidence the raw openings are non-anatomical. No facial closure applied. Census unchanged.

### AP forearm receptor-cutoff exercise and lateral elbow hold

[Draft #103](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/103) adds paired AP forearm acquisitions to the learner knowledge check: a 75 mm patient shift places the elbow end beyond the active receptor even with the collimation fully open. The comparison recentres the same shared mesh. The offline bounded fixed-axis-plus-glide study retained sampled joint proximity and no bone intersections only through +30° and −20° respectively. This rejects the tested family, not all elbow motion; capsule and skin remain unqualified. No lateral flexion or readiness tier changed.

### 14 December 20:00 UTC — PA basal rendering review (offline, draft #104)

[Draft #104](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/104), `ee4a3ded1e90b80e60897a331967f30b5b60971e`, compares the neutral shared PA pose at 180 cm SID, 125 kVp and 2 mAs. Full versus narrow field changes inferior excess beneath the most inferior projected lung sample from 93.55 to 6.55 mm. All 99,225 common pixels retain the exact primary attenuation line integral. Visual comparison with the committed Häggström CC0 PA confirms that a high-appearing basal transition remains after narrowing the field; this does not identify a clinical cause or imply a specific anatomical correction. Script and existing PA field regression passed. No runtime changes, no new qualification, no deployment. Preserve the separate requirement for matched lung, diaphragm and thoracoabdominal interfaces in the same scene.

### 14 December 23:00 UTC — Combined ankle candidate locally verified

Reconstructed only [#94](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/94) and [#95](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/95) on the live baseline `f21705d42898bebf3adaa84f6f693fbcda01e23f`. Candidate tree `d348f011e2a9cd9e8bef04629becdbfc7716ef03` passed the prepared full build (232 validated files) and real Chromium/WebKit at 390 and 1280 px. The four-frame near-AP/worked mortise × old/new detector check confirmed identical same-pose primary attenuation, primary detector signal and field masks across detector models. The actual exposure followed anatomical rotation; model overlap changed from 10.62 to 5.17 mm. Wrong-turn, fresh reveal-only annotations, clipping suppression and unchanged lateral detector output were checked. The figure is a simulator geometry sample, not a clinical measurement. Local verification only; no branch pushed, scope selected or production action taken. Coverage census unchanged.

### 15 December 02:00 UTC — WebKit collimation regression test timing

[Draft #105](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/105) changes only the browser test, not the collimation controls. WebKit traces showed the controlled horizontal value remained 0 during dispatch but reached 72 mm by the next animation frame for elbow and 139 mm for PA chest. The old test passed five local repeats, so the precise hosted trigger is not proven. The draft waits only for synthetic pinch results, using the same sizing tolerance and closed-field checks; a deliberate no-motion control still fails. Native Chromium touch and single-pointer assertions are unchanged. Local WebKit and Chromium checks passed on pinned live app bytes; hosted checks pending. No runtime, coverage census, or deployment changes.

### 15 December 05:00 UTC — PA review separates coverage from inspiration

[Draft #106](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/106) `44c43c65204a48b3bcc29e1c05428d74f763bcab` labels inspiration as unassessed after the learner submits an independent review. The fixed source cannot model a change in breathing. Both projected lungs can fit without establishing clinical inspiration. Reference teaching criteria remain available and incomplete and full fields still report distinct geometry. Prepared build and exact 232-file local stamp passed. Verified actual independent exposures in Chromium/WebKit at 390 and 1280 px, including clipped and fully covered lung bounds, no reveal before submission and clearing on reposition. Full PA smoke passed on mobile Chromium and desktop WebKit; tested assets and frontal chest pack exactly match final dist. No anatomy, acquisition, score or deployment changes. The independent [#105](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/105) test-only draft passed all four hosted GitHub workflows; separate Workers Builds remains red. Coverage census unchanged.

### 15 December 08:00 UTC — Finite adapted hip detector frame (offline #107)

[Draft #107](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/107), `f2b99bc4d1ee99f693a3a9b5242991f04d6375fd`: in four controlled same-pose femur tests, legacy centred projection applied to the offset tube missed finite outer-chord length by up to 66.24 mm per sampled cell; projection-only correction left up to 0.608 mm path error. True physical ray metric agreed within 0.000031 mm over the tested cells with independent finite triangle intersections. The Hip and Femur packs exactly share the left femur, hemipelvis and hip/knee capsule triangles after one known translation. Right lower-leg labels exist in the pinned source index but actual articulation, skin, opposite-limb overlap and all tissue-path physics are unqualified. This is not a DRR, new pose or deployment. Coverage census unchanged. #106 independent PA review passed all four hosted GitHub Actions.

### 15 December 11:00 UTC — Opposite-leg rigid pivot rejected (offline #108)

[Draft #108](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/108), `d4e6d420949c14cd173a8f28b60737a5730cd5f9`: exact atlas mesh extraction and finite detector checks for the opposite femur, patella, tibia and fibula. For both affected-side setups, 315/400 sampled rays near the projected hip meet opposite bone in neutral, and 0/400 do at each sampled raise. However, every raised test increases moving femur/hemipelvis triangle intersections above the native neutral baseline (45 to 63–79 in the left-hip setup, 22 to 63–76 in the right-hip setup). A clear witness does not establish correct joint motion. Reject the rigid pivot; preserved anatomy and current positioning-only UI. No exposure, release, or census change. Exact #107 passed all four hosted GitHub Actions.

### 15 December 14:00 UTC — Off-centre multi-material transport (offline #109)

[Draft #109](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/109), `bf82b8489f32ebf1391d5812802882b4c3c9a3a8`: 6,816 detector samples per source position, four source positions and three spectra. True path lengths per material before mixing agreed with the independent finite-segment box oracle within 1.3e-12 mm and 2.7e-14 log attenuation. At the representative hip offset, a projection-only correction left a maximum log error of 0.04275; adjusting after spectral mixing left 0.00519. This synthetic check does not qualify shared skin, articulation, clinical appearance or acquisition. Adapted hip remains positioning-only. Hosted #108 passed all four GitHub Actions. No deployment or census change.

### 15 December 17:00 UTC — Matched PA exposure-noise assessment

[Draft #110](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/110), `95aaf21fbf77902d863c671f05c2741f33ddb148`, adds a scored PLATECAANN case. The same PA anatomy, kVp, SID, field, and detector are rendered at the reference mAs and one quarter of that setting. The learner submits both answers before seeing the feedback and matched pixel crops. Browser checks verify exact crop pixels and substantially increased grain with comparable average display brightness. The lesson distinguishes detector feedback from brightness and patient dose, and does not recommend either simulated setting clinically. This is independent of the forearm case in #103 and does not change the X-ray workspace or readiness census. All four hosted GitHub checks passed for the separate offline #109.

### 15 December 20:00 UTC — Tube’s-eye pixelation separated from mesh shape

[Draft #111](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/111), `7ea62ad455a3d3c0beed7da38eb2dcaebea509cf`, doubles the optical sampling grid without changing any patient vertex, camera, exposure, light-box control, or 3D room rendering. It keeps depth and occlusion between skin and internal anatomy. Paired baseline/candidate Chromium and WebKit checks at 390 CSS px (3× density) and 1280 CSS px held view and field geometry fixed and produced byte-identical exposed images in AP elbow, PA chest and supine AP abdomen. Finer pixel stairs are visible in the elbow comparison; larger contour notches and patches remain in both frames. Those need separate work on the underlying surface and pose. Operational resolution improvement only, no new anatomy validation, readiness credit or production deployment. Separate Learning #110 passed all four hosted checks.

### 15 December 23:00 UTC — Elbow exterior self-crossing screen

[Draft #112](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/112), `6d9e25345032353dccff0965ff3a26e91cbcdfbb`, uses the exact live elbow and earlier smoother #50, confirming identical bone and muscle positions in 17 matched posed frames. A strict nonadjacent exterior-crossing check found none at the sampled 90° views or neutral-axial 91°–93°; both models crossed at 94° (32 and 40 triangle pairs) and 100° (128 and 184 pairs), even with positive minimum detector depth. Unlike the live shell, #50 has no nonmanifold edges, but neither an interpolated surface nor a closed topology fixes the bend. Counts from different tessellations are not severity; this neither explains the 90° contour notches nor proves uninterrupted or clinical clearance below the sampled onset. Offline only, no cap or runtime change, readiness census unchanged. Separate #111 Shared detector passed its same-SHA WebKit rerun; hosted Learning was cancelled during validation and is not green.

### 16 December 02:00 UTC — Differential gate for elbow flexion

[Offline draft #113](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/113) `0c362278d31c16e2fd4734453664223d874a25d4` follows #112 without changing runtime. The production elbow blend reverses local orientation at 11 of 49,258 sampled skin points at 90° even while the discretely posed shell has no strict nonadjacent crossings. Independent numerical differentiation agrees with the closed-form determinant. A flatter blend applied to both skin and muscle preserves rigid anchors and delays crossings from 94° to 95°, but still reverses three skin samples at 90°, crosses at 95° and worsens sampled crossings at 130°. Rejected. No claim about the cause of visible notches at 90°, reference accuracy, safe limits or tissue attachment. Next valid change must satisfy both inversion and crossing screens with the same patient geometry; the bone-contact gate remains independent. All four hosted GitHub checks passed for the separate #112. No deployment or readiness census change.

### 16 December 05:00 UTC — Preset tube current isolated from manual settings

[Draft #114](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/114) `01a977890622437af34e6bae2ebbd737d1a487c5` fixes an Advanced settings mismatch in PA chest and AP elbow. Previously a manual 500 mA selection remained locked into Preset and shortened the displayed time despite restored preset mAs. The existing preset default of 200 mA now stays separate; manual adjustments remain under Advanced, and kVp/mAs stay visible and editable in Manual. Paired 390/1280 CSS px Chromium/WebKit checks verified correct calculated time and eight byte-identical acquired image pairs. No dose, pixel, technique table, anatomy, score or deployment changes. All four hosted workflows passed for separate offline #113; no readiness census change.

### 16 December 07:55 UTC — First authorized release verified live

[Release #115](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/115) combines the ankle mortise overlap lesson and frontal detector response (#94–95), both native AP hip sides and detector contrast (#98–99), and preset tube-current isolation (#114). All four exact GitHub workflows passed; Shared detector passed an unchanged-SHA rerun after the known synthetic WebKit gesture failure. The exact full local build, ankle AP/mortise/lateral, AP hip sides and Position Fix passed on phone and desktop in Chromium and WebKit. Main and production are `f176b58dc4ca8b0ed9ce24058840ff7a1e001f27`; the [production workflow](https://github.com/onelittlespark-9/Bucky-lab-2.0/actions/runs/49746349493) succeeded and the served app script matched the qualified build byte for byte. The remaining combined room, detector, setup, anatomy and Learning package is held pending integration checks. Offline and anatomically unqualified experiments are not release candidates. Comparative readiness census is unchanged.

### 16 December: remaining rollout and PA rotation Learning evidence

[Release #117](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/117) completed the approved product rollout: one-finger collimation with a lit starter, finer tube’s-eye preview, detector/positioning fixes and additional worked Learning cases. Adapted hip and shoulder remain positioning only. All four candidate checks, the [production workflow](https://github.com/onelittlespark-9/Bucky-lab-2.0/actions/runs/49756014681) and the exact public app asset were verified. Current live/main: `fcb82c741eccb318b72b18dff81f0ecdcbff133f` (build 367). Unqualified elbow movement and offline research stayed out.

L2 held draft [#118](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/118): the existing PA chest rotation review now links the median sagittal plane concept to a matched pair of actual simulator acquisitions. It projects medial clavicle and posterior T3 model landmarks onto the captured frames after submission, without modifying the images. The same model's horizontal gaps are 16.7/17.1 mm at neutral and 27.4/6.5 mm after +4° yaw, in image left/right order. Verified exact physical guide checks and phone/desktop Chromium browser review; hosted validation pending. These are illustrative detector distances, not a clinical acceptance threshold. No simulator positioning, anatomy, image generation, readiness census or production change.

[Draft #118](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/118) subsequently passed all four hosted workflows, including the Chromium and WebKit Learning checks. It remains held.

### 16 December: captured femur field review

[R3 draft #119](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/119) guards saving the AP and lateral femur fields using the acquisition's sampled detector area, and differentiates jaw cutoff from a target off the detector. For the registered distal AP case, the old 379 mm centred field would save even though row 404 is not irradiated and the planned 8 mm margin extends into it. A 380 mm field captures that row. The validator checks the actual field mask; Chromium phone and desktop cover cutoff, fully open off-detector, corrected pair capture and rotation invalidation in both projections. No change to rays, anatomy, acquisition output or assessment/clinical readiness. Full hosted checks pending. Main/live remain build 367.

[Draft #119](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/119) subsequently cleared all four hosted checks and remains held.

### 16 December: ankle skin articulation, offline only

[A1/A2 draft #120](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/120) reproduced an ankle bone–skin mismatch using the exact live pack. Of 26,617 sample vertices, the two-axis test detects only fibula escapes at the failing baseline settings (72 at −35°, 90 at +60°). No sampled local skin inversion was required. Moving the shared soft-tissue/skin blend towards the foot improves the fibula at some poses but causes heel bone escape at +60°, so all three trials were rejected. Before changing motion, use local support near both fibula and heel, preserve shared internal/exterior motion and run contact, containment and matched exposures. No acquisition, production or clinical qualification change.

All four hosted checks passed for the offline #120 checkpoint.

[A1/A2 follow-up #121](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/121): local fibula support with talus and heel protection preserved all sampled bone containment at 14 settings in the strongest trial, including the previously failing endpoints. It nevertheless folded 290 sampled skin and 704 internal tissue points at +60°, so it was rejected. Bone movement and neutral source stayed unchanged; only the unused candidate's soft-tissue transform changed. Do not enable this or repeat radius/width variations. Require an orientation-preserving constrained method and independent contact/surface checks if the ankle is resumed. No clinical, activity census or production change.

### 16 December: locate the PA basal transition before changing the source

[Offline #122](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/122) pins the exact live frontal pack and neutral PA beam. The strong basal transition is already present in raw lung ray depth: skin and cardiac interval handling leave the sampled edge at the same location, and the primary, detector-adjusted and final full-field image edges are within 2 mm of it in 14 columns at two scales. All 99,225 common lung and primary samples agree between the open and tighter field. This does not establish normal shape or a diaphragm displacement. Compare rib-relative profiles against independent upright PA references and verify a coupled lung/base/rib/abdominal source before moving anatomy. Offline script, typecheck and live-source field regression passed; no runtime or census change. #121 subsequently cleared all four hosted checks; it remains rejected for tissue folding.

### 17 December: separate breathing from beam coverage in the PA worked example

[Learning draft #123](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/123) adds the published same-patient PA expiration and inspiration pair as optional evidence after both answers and the existing beam-edge comparison. The original blue reference line is not a jaw. Both images are credited, enlargeable and stay side by side at phone and desktop widths. The reconstruction and first-attempt scoring are unchanged. This does not qualify a breathing mode, clinical PA anatomy or exposure rules. #122 has also cleared all four exact hosted checks. Independent upright PA basal qualification remains open: SCR's public landmark sets cover lungs, heart and clavicles, not the rib alignment needed for the planned comparison. No census or production change.

### 17 December: C7–T1 coverage versus superposition

[Offline #124](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/124) confirmed native T1 is retained in the existing cervical pack: 30 whole source slices at the junction match the thoracic pack byte for byte. In the default lateral fixture, projected C7 and T1 boxes lie inside the captured field. Counterfactual lateral-depth removal shifts unscattered primary signal well before processing; the effect also affects C4 and does not isolate shoulder anatomy. Neither test is valid clinical positioning, and neither is enabled. Next verify the source shoulder and thorax interfaces before attempting any posture change. Offline audit, existing detector check and typecheck passed. No runtime or readiness-census change. #123 cleared all four exact hosted checks and remains held.

### 17 December: actual native shoulder masks at the cervical interface

[Offline #125](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/125) matches every source voxel to the live source patient and reads the exact binary source labels. The cervical crop retains C7/T1 and both clavicles but cuts 528 left and 331 right scapular mask samples. At roughly 3 mm spacing the humerus and scapula masks share 68 left and 49 right centres; these are boundary ambiguities rather than proof of real anatomical intersections. The source does not name cuff, major shoulder muscle or capsule layers. A larger matched crop alone cannot qualify articulation. Keep runtime unchanged until a finer same-patient interface and paired soft-tissue motion are qualified. Exact diagnostic and syntax checks passed. No census change. #124 has since cleared all four hosted checks.

### 17 December: show radius and ulna alignment in wrist Position Fix

[Draft #126](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/126) reveals two native outline midpoints after the lateral wrist worked correction is opened. It compares one captured distal-forearm row: wrong-way 14.47 mm, initial 12.88 mm, partial 8.61 mm, worked 3.68 mm. The guide is unavailable during live recalculation or when either outline is clipped. All eight matched baseline/updated wrist case comparisons retain identical pose, field, primary rays and acquired pixels. The guide does not assess the DRUJ space, carpal alignment, clinical adequacy, or a new pose. No scorer, census, or production change. #125 hosted checks all green; its anatomical no-go remains.

### 17 December: teach expected overlap in Hand DP oblique

[Draft #127](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/127) corrects the exposure reference: separate first/second heads and slight fourth/fifth head overlap are expected, unlike broad overlap into the shafts. At 0.5 mm sampling the exact existing supported model changes fourth/fifth distal overlap from 0 mm² in PA to 13.25 mm² in the default oblique and 36.50 mm² with another 15° of rotation; fourth/fifth midshaft overlap remains zero at the default, then reaches 41 mm². The same direction holds at 1 mm sampling. The witness is a projected source-band proxy, not a joint-space or clinical threshold; second/third overlap, independent finger positioning and comparative image detail remain open. No pose, image processing, grading, census or production changes. #126 exact hosted checks all green.

### 17 December: AP abdomen lower edge is present in the native acquisition

[Draft #128](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/128) verifies all 6,988,800 original s1397 voxels and confirms the retained abdomen starts at native slice 0. Both hips and femurs meet that face; 349 retained samples exceed 250 HU there. The existing bladder box reports field coverage correctly but cannot establish symphysis visibility. Widening only the lower edge preserves all 133,000 common primary rays and restores 17,500 attenuating samples in neutral. Translating the same model superiorly brings the cut face onto the detector with fully open jaws; last attenuating row is 392/429. The missing continuation is not a jaw or display setting; no runtime or comparative-readiness change. Exact numeric/source checks and both current Chromium browser sizes passed. #127 all four hosted checks green, and local full Learning browser passed at both widths.

### 17 December: separate knee and ankle coverage in long lower-leg review

[Draft #129](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/129) replaces the misleading generic percentage after independent manual AP/lateral review with separate named projected-bone bounds. At the standard +6 mm start, the old window reports 100% of itself while the ankle is jaw-clipped and the knee model bounds extend beyond the receptor (−36.55 mm AP, −25.90 mm lateral). Opening the lower field restores 3,060 AP / 2,944 lateral attenuating samples inside the ankle bounds with common rays held exact; moving the whole model to −32 mm makes the knee bounds fit but takes the ankle bounds beyond the detector. The check uses captured sample footprints, not clinical margins or joint alignment. Pose, radiographs, settings, grading, credit and census unchanged. #128 offline abdomen audit passed all four hosted checks.

### 17 December: AP abdomen iliopsoas contrast traced to primary rays

[Draft #130](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/130) verifies that the exact live source retains all left/right native iliopsoas labels and samples. Neutral matched lateral-margin pairs (1 mm integration, ±3 detector mm) show signed median primary differences 0.2995 left versus 0.0190 right, expected detector differences 0.2725 versus 0.0238, and displayed 13 versus 1 grey codes. Median absolute noisy-pair error is 3 codes. The asymmetry persists on two ray steps, two pair spacings and after screening strong overlapping material. This refutes a display-only explanation at these points; it does not qualify anatomy, normal appearance or a symmetric contour. No processing/runtime change. #129 passed all four hosted checks; neither draft is deployed.

### 18 December: distinguish oblique foot bone coverage from the margin

[Draft #131](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/131) fixes a false off-receptor warning when the padded guide overruns a detector but the bones fit. At −22 mm model translation the registered bone bound ends at 294.249 mm while the 8 mm padded box reaches 302.249 mm on a 300 mm receptor. A shorter field ending at row 286 really clips the bone bounds; opening it adds 950 attenuating samples in the lower strip while common rays agree. The existing rotated/angled off-receptor witness still shows bone near row 308. Assisted and post-review messages now separate these scenarios, using the sampled detector footprint for exposure feedback. Exact tests at 390/1280 verified unchanged acquired pixels. No centring, geometry, credit or census change. #130 remains an offline diagnostic with all four hosted checks green.

### 18 December: identify what limits OM and OM30 detector contact

[Draft #132](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/132) tests 473 sampled configurations with the exact shared head, exterior and retained cartilage. The existing 45° model angle is limited by the chin envelope (nose 44.65 mm away). The closest pair at zero yaw is 9°, with the native nasal septal cartilage about 11.76 mm in front of the entire synthetic skin; both gap estimates still exceed 13 mm. A mostly turned 7°/−43° witness still has both estimates above 6.8 mm. The limiting points were inside the physical panel throughout the tested sample, so changing detector footprint alone does not resolve the issue. Using 9° instead of 45° changes 35,589 OM / 29,272 OM30 primary cells and moves the projected orbit rim 37.87 / 27.60 mm. Do not bypass cartilage or alter a clinical baseline to improve gap readouts. No runtime or census change. #131 exact hosted checks all green.

### 18 December: DP foot beam angle versus moving the foot

[Draft #133](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/133) adds a ninth Position Fix exercise with live projections of the same table-supported foot. Keep collimation, exposure and pose fixed when changing the beam; or move the foot to test the alternative. The worked comparison shows the registered third-metatarsal-base cue only after reveal. At 0° its row is 159.570 mm; at 10° heelward it is 169.078 mm. Sliding the foot 9 mm heelward instead gives 169.012 mm but leaves more than 1,000 primary samples materially different. The angle-only pair has identical posed vertices and detector masks. The model shows projection geometry, not clinical joint-space adequacy or a repeat threshold. No Radiography acquisition, exposure presets, clinical qualification or census changes. #132 all four exact hosted checks passed.

### 18 December: make the starter light field directly accessible

[Draft #135](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/135) removes a misleading Adjust collimation shortcut: the old button scrolled to the field but did not switch it on. The detector view previously sat below the 3D room and could be collapsed; it now stays open, and appears above the 3D room on phones. Real 390 px Chromium touch on PA chest and AP elbow verified moving from the field interior, all four resizing edges, and page scrolling outside the field without any setup or view-mode tap. The 64 mm lit starter, sparkle, keyboard/numeric options, true closed-jaw exposure block and acquisition geometry are unchanged. This is a separate draft, not part of the approved eight-draft release #134. No coverage or qualification status change.

### 18 Dec 2026 — bounded optical evidence (A1/R2)

- Live baseline: build 369 (`435c7952fb1478187fdb28d388b919b75d4e5be5`), including #134 and #135. Draft #136 corrects divergent tube’s-eye depth order and passed four hosted checks; unchanged acquisitions confirmed for PA chest, AP elbow and AP abdomen.
- AP abdomen supine #137 (draft): partial-volume interpolation on the same registered source decreased frontal optical depth-step P95 from 0.692 to 0.458 mm. The contact proxy, posed attenuation and full 3D room exterior are unchanged. At 390 and 1280 CSS px, exact captured radiograph and full 3D canvas matched build 369; optical preview used the new contours. Raw 3 mm thresholding was rejected because roughness and triangle count both increased. Hosted full checks pending. Other regions, arm articulation, source coverage and clinically comparative image fidelity are not qualified by this work.
- AP and lateral lumbar draft #138 (stacked on #137) reuses the same-source interpolated profile for the tube’s-eye preview only. Larger frontal depth steps (P95) dropped from 0.684 to 0.503 mm, and lateral from 1.360 to 0.974 mm. All 45 tested lateral settings with and without surrounding context retained exact support correction; the new contour cleared tested supports by at least 3.94 mm. Phone and desktop 3D room canvases and captured X-rays stayed byte-identical. All four hosted checks passed on `e3a61918bb3f281cf13a67540951178efb74fd62`; not deployed. No change to clinical qualification, underlying spine anatomy, or other projections.

### 18 December: build 370 and the articulated knee

[Combined release #141](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/141) is live in build 370 at `da2df9680e18580f20436b5fb57fdeab5afb0aaa`. This supersedes the held status of the above #136–138 optical changes, and includes translucent landmarks, finite femur seating, and a fitted shared thigh/knee-side contour in the **Femur** exam. AP and lateral femur passed production phone and desktop acquisition, including the captured field cutoff. The fitted shell is not full-body and does not qualify articulation or clinical realism.

[Offline #142](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/142) screened that donor contour on the separate articulated **Knee** pack. All three variants lost previously enclosed tissue during flexion; two lost bone enclosure at the largest sampled setting. The existing knee shell itself has sampled bone outside at 110°. Do not substitute the transferred shape until a knee-specific coupled deformation preserves contents and passes fold, contact and acquisition gates. No runtime or census change in #142.

[Offline #143](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/143) separates two existing Knee faults: the shared skin map can fold locally (sampled edge witness at 42.348° of simulator control), and the rigid femur/tibia pair begins crossing in the separate 42.5° to 42.6° bracket. Skin self-crossings are present at tested 60°; first new sampled fibular escape is at 98° using dual-axis parity and deduplicated bone vertices. These are model diagnostics, not usable-range limits. Prioritize a validated contact path and then shared deformation, not another neutral contour fit. No runtime or census change.

[Offline #144](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/144) tested 197 bounded shifts per sample on the native Knee bones, with both proximal tibia neighbourhoods kept close to their neutral femur distances. Eight reachable offsets passed the sampled 43° gates; all 81 close candidates at 45° still crossed. This is a rejection of this limited glide, not proof of a safe range or impossibility of a better path. Do not repeat translation-only trials without new kinematic evidence. No skin, acquisition, runtime, or census change. #142 and #143 exact hosted gates passed.

### 19 December: AP hip positioning render cost

[Draft #145](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/145) keeps the existing 212,132-triangle closed skin and reuses its rest normals for the rigid AP hip controls. Left/right sampled poses kept exact optical depth. Phone and desktop Chromium builds retained the same room and tube's-eye appearance (maximum two channel codes after canvas compositing) and the same acquired X-ray bytes. Warm normal preparation over ten poses was 44 ms versus 2,001 ms locally, not a total render benchmark. No exposure, source, articulation or qualification change. #144 exact hosted gates passed; no deployment.

### 19 December: finite lower-leg support

[Draft #146](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/146) seats the same positioned tibia/fibula and shared skin against the finite equipment before rendering or acquisition. AP and lateral default gaps were 8.000 and 10.577 mm and are now 0.25 mm. Ninety supported pose checks and both released-versus-candidate phone and desktop Chromium comparisons passed, including the independent knee/ankle coverage feedback. Captures change physically at the same settings because magnification changes; detector masks are identical. The default knee-end teaching target is still off the detector. No source, clinical qualification, census or deployment change. #145 exact hosted gates passed.

### 19 December: laterality review case

[Draft #147](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/147) adds an eighth Reporting knowledge-check case, using an AP hip reconstruction with a conflicting acquisition-side marker represented by an overlay. Learners decide what the evidence establishes and what to check before release. Only after answering can they compare the worked, independently verified side. Both canvases contain byte-identical detector pixels; the teaching overlays, not an acquisition marker or pose, change. First-attempt scoring and matched views passed in focused phone/desktop Chromium; the first hosted Learning run stopped on a stale case-count assertion in the existing PA helper. The corrected draft `1c13f0415e5ff5e4d9d44bd8769775a841790b9d` checks that sequence position in the full eight-case test, preserving all earlier chest image and scoring checks. No app code changed in the correction; all four exact hosted checks passed, including Learning run 50479630298. No Radiography, qualification, census, or deployment change. #146 exact hosted gates passed.

### 19 December: lateral foot detector contrast

[Draft #148](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/148) limits the existing transmitted-scatter model to the atlas lateral foot. Across 2,056 dense-path pairs the median expected contrast transfer rose from 0.278 to 0.718, and grayscale separation from three to six codes. Primary rays, skin, field and settings are unchanged. On phone and desktop Chromium the real lateral exposures changed, while DP and oblique were byte-identical. No clinical or release qualification; native overlap and independent comparison remain open.

### 19 December: lateral foot receptor versus jaw cutoff

All four exact hosted gates passed for #148 (50496574075, 50496574049, 50496574076, 50496574064). Independently held [draft #149](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/149), exact `bf62d975c471e9923a511f41ad42ff034ae774ba`, checks the source calcaneus and 14 phalanges separately after submission. The old rectangle was 100% with the heel at row 303.36 or toes at row −2.20 on a 300-row receptor. At neutral, opening a jaw cut restored 459 heel-band rays above the test attenuation threshold. Eight matched acquisitions per build across 390/1280 Chromium remained byte-identical; no anatomy, centring defaults, credit, clinical qualification or production change. Coverage of the midfoot and clinical lateral superimposition remain open. The census is unchanged.

### 19 December: AP hip physical receptor markers

All four exact hosted gates passed for #149 (50514903993, 50514903992, 50514904014, 50514903961). Independently held [draft #150](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/150), exact `d6caf7bbe80e7721e5bb829646fd50307943ec3d`, adds opt-in L/R physical markers to AP hip only. Marker position is fixed on the receptor, independent of patient pose and the selected anatomy side. For each native side the full L/R occupy 72/112 acquired cells; a five-row jaw clip leaves 57/72, and a central field excludes all. Unmarked default exposures, patient rays and field are unchanged. Matched 390/1280 Chromium and the existing elbow marker gate passed. The current AP hip image is not a clinical laterality or coverage qualification. No production or census change.

### 19 December: AP hip assistance history

All four exact hosted gates passed for #150 (50532968251, 50532968234, 50532968237, 50532968340). [Draft #151](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/151) independently corrects an assessment transition reproduced in local builds of production 370 and #150. Switching native hips had kept manual technique but erased the use of assistance; it now retains that history. Exposure still works, but an assisted attempt does not unlock independent critique. Guide use, explicit preset use, a truly unaided switch and fresh manual review passed at 390/1280 Chromium. Matched acquisition canvases were byte-identical. No anatomy, clinical qualification, census or release change.

### 19 December: AP elbow finite detector support

All four exact hosted checks passed for #151 (50535921644, 50535921563, 50535921670, 50535921549). [Draft #152](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/152) seats the existing shared AP elbow against the modelled finite detector. Default gap 44.957 mm now 0.25 mm, with 24,417 changed primary paths at the same aperture due to changed object distance. Thirty-five of sixty sampled poses seat at the margin; twenty-five retain clearance through the original front-plane guarantee. Verified 390/1280 Chromium actual room and detector outputs, unchanged lateral optical and exposure pixels, and full inboard markers. Existing articulation limits, Learning frames and clinical qualification are unchanged. No deployment or census change.

### 20 December: offline elbow skin interpolation screen

All four exact hosted checks passed for #152 (50551748981, 50551749030, 50551748961, 50551749014). [Offline #153](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/153) compares two manifold interpolation routes on build 370's elbow using identical anatomical point and bend transforms. Both remove 65 unmatched neutral edges; the all-layer variant reduces the sampled 90° lateral edge variation from 1.027 to 0.804 mm but loses 13 previously enclosed muscle sites at 110°, then 12 bone and 44 muscle sites at 130°. The bone-seeded route already loses 12 muscle sites at neutral. Both reject. These are model settings and vertex screens, not a clinical range or continuous validity proof. No runtime, acquisition, census or production change. Do not repeat neutral-shell smoothing without a new source-matched motion model.

### 20 December: tissue signal beneath a recorded side marker

All four hosted checks passed for offline #153 (50568377913, 50568377940, 50568377930, 50568378060). [Draft #154](https://github.com/onelittlespark-9/Bucky-lab-2.0/pull/154) keeps physical marker counts and pixels unchanged, but uses the sampled in-field marker mask to omit such shadows from review's tissue signal estimates. An overlapping 72-cell elbow fixture previously yielded a 10.1% low-primary fraction, now 0.0% on the same acquired signal. On phone and desktop Chromium, the marked and unmarked pictures were byte-identical to their matching baseline captures. No dose, grade, clinical qualification, census or deployment change.
