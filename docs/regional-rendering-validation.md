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

## Release hold: positioning corrections are not anatomical acceptance

* Lateral chest receptor contact now uses rotated detector coordinates. The left flank no longer penetrates the detector in the tested contact zone. This does **not** repair arm articulation or qualify the lateral chest image. A matched scatter-suppression experiment exposed more structure but produced unacceptable noise and is not included. A prototype that deformed the arms and skin together introduced envelope artifacts and is also excluded.
* Occipito-mental views now face the receptor and have adjustable rigid head extension. They retain their distinct beam angles. The same posed mesh drives the room and the exposure; clinical demonstration of the orbital floor and sinus regions remains unverified.
* In the workspace, lateral chest and odontoid are labelled positioning-only. Do not interpret an all-projection nonblank pass as proof of those images being suitable for critical analysis.

Geometry reference: [ICRP posture comparison for lateral chest](https://www.icrp.org/admin/2024-07-22_TG113-Workshop_D-Sutton.pdf#page=18); [Al-Mustaqbal University, facial bone positioning](https://uomus.edu.iq/img/lectures21/MUCLecture_2024_71316552.pdf#page=58). The source files and any numerical test fixtures are not clinical acceptance images.

### Shared shoulder/skin candidate: failed containment

The independently fitted MakeHuman surface is closed and consistently wound at rest, but it failed the new offline containment screen against the existing registered chest. An area-weighted sample found 31 of 38 required structures below the provisional 99% containment gate, including both lungs and most lower ribs. A known enclosing fixture passes the same check. This fit is not an eligible anatomy source for either the room or the X-ray. Next qualification requires a tighter source fit, testing the same fitted skin and bones in both the arms-down and raised-arm poses, and reviewing matched lateral reconstructions for the thoracic spine and posterior lung recesses. The gate is a geometry precondition, not clinical validation.

Reproduce with `python scripts/qualify-makehuman-chest-fit.py` after producing the existing registered chest pack and MakeHuman rest fit. It requires NumPy, trimesh and rtree; it returns 2 if the candidate fails and writes per-structure results next to the rest-fit report.

### Lateral chest: source-fit and arms-up review

An offline candidate corrects the MakeHuman torso surface around the registered
skeleton and organs, preserving the source organs unchanged. It turns the two
humeri and their weighted skin around the same shoulder pivots. The resulting
triangle buffers feed both the real room preview and the reconstruction, without
a separate volume. The lateral comparison pins the T7 landmark to the same
receptor distance, so a 3.46 mm difference from automatic detector contact does
not contribute to the before/after change. The review assets cannot be selected
in the workspace and are not in the deployment bundle.

| Screen | Result |
| --- | --- |
| Same area-weighted surface samples, 44 structures × 480 points | Initial fit failed 31 structures; adjusted rest and raised meshes each enclosed at least 478/480 points for every tested structure. |
| Closed, consistently wound, no degenerate faces | Both adjusted poses passed; this does not exclude self-intersection. |
| Shoulder strain and shaft clearance | Rejected: 84 raised triangles exceeded the provisional area-ratio bounds (0.2×–4×). Both humeral shafts still extended about 14 mm below the higher apex in source height. |
| Matched 120 kVp, 4 mAs, 180 cm reconstruction | Room and attenuation both changed with the same pose. On visual inspection, the raised shoulder skin has a visible fold, and the upper lungs, spine and posterior recesses are still not clear enough. |
| Separate shoulder-girdle experiment | Rejected: a trial adding 10° clavicular elevation and 20° scapular upward rotation moved both shoulder blades and clavicles partly outside the skin. Those transforms are not included. |

Next fit the shoulder girdle and adjacent skin as a coupled system before
qualifying apex clearance and reviewing the lateral image. The current chest
pack does not contain forearm or hand bones. No application anatomy, selector,
or production deployment was changed.

Reproduce after the existing registered-chest acquisition and rest-body fit,
with NumPy, SciPy, trimesh and rtree (optionally embreex for faster containment).
Use the node review renderer after the fit report is written. Exit 2 means the
fit was rejected and the output is for offline investigation only.

```sh
python scripts/fit-makehuman-review.py
python scripts/fit-lateral-chest-review.py
node --import tsx scripts/render-lateral-fit-review.ts
```

### Coupled shoulder-girdle pass

The second offline fit raises each collarbone about its medial joint, carries
the shoulder blade at the lateral clavicle, and moves the humeral head with its
socket while rotating the arm. The same fit drives the nearby skin, with local
fairing and a triangle-area constraint. Attachment anchors are checked and the
review renderer verifies the six moving bones remain rigid and that lungs,
ribs and other stationary anatomy do not move. The simplified axes are
informed by the direction of motion in [Ludewig et al., 2009](https://pmc.ncbi.nlm.nih.gov/articles/PMC2657311/);
they are not a measured kinematics model.

| Matched screen | Result |
| --- | --- |
| Sampled containment | All 44 structures pass in both arms-down and raised poses. |
| Humeral shafts in source height | Raised shafts are 23.5 mm above the higher apex, compared with 13.8 mm below it in the humeri-only test. |
| Perspective view at the same T7 detector distance | Projected shaft overlap with the union of both lungs goes from 1,605 to 0 pixels on the 175×215 mask. The top-30-mm apex-only mask has no shaft overlap in either pose. This measures shafts only, not the arm skin, clavicles, scapulae or image readability. |
| Local skin strain | Six area outliers remain, down from 84 in the previous raised candidate. The screen threshold is unchanged. |
| Non-adjacent skin crossings | **Failed**: 212 pairs at rest and 266 raised. Of those, 92 and 204 respectively touch the shoulder band defined in rest coordinates. Being closed and consistently wound did not detect those folds. |

The comparison still shows an axillary fold and insufficient posterior
thoracic detail. The next candidate needs an intersection-free shoulder and
axilla at rest and during motion, not a contrast-only adjustment. No CT
workspace, application anatomy, or production release was changed.

Run the coupled candidate explicitly; exit 2 is a rejection, not a build error:

```sh
python scripts/test-shoulder-girdle-fit.py
python scripts/fit-lateral-chest-review.py --coupled-girdle
node --import tsx scripts/render-lateral-fit-review.ts
```

An optional follow-up re-extracts the skin from the **posed mesh** on a 4 mm
lattice, with no scan data. Both the room and radiograph use this new skin
surface and the same posed bones. The sampled containment and disjoint
triangle crossing screens pass at both endpoints (zero detected crossings,
one watertight shell each). This reconstruction grows the whole-body shell
volume by 5.9% at rest and 6.5% raised, and changes the vertex topology, so
the original rig and its strain rejection still stand. Intermediate poses,
skin surface accuracy, interactive performance and diagnostic image detail
have not been qualified. The re-extracted shell remains offline.

```sh
# Install the optional scikit-image dependency for this review.
python scripts/fit-lateral-chest-review.py --coupled-girdle --extract-shell
node --import tsx scripts/render-lateral-fit-review.ts
```

### Volume-matched skin through shoulder elevation

The new offline motion pass fits a smooth signed-distance contour to the
same posed skin, selecting the contour to match the signed volume of that
input mesh rather than padding the outward edge. It simplifies small surface
triangles before the independent containment and crossing checks, not by
weakening either threshold. Bones and organs retain their registered
geometry and the same shoulder-chain motion. No clinical volume data is used.

The pass samples 0°, 40°, 80°, 120° and 165° against the same registered
anatomical surface samples. It rejects any pose with a split or open shell,
degenerate faces, detected non-adjacent crossings, more than 2% signed
volume error, or any required structure below 99% sampled containment.
These are discrete engineering checks. They cannot prove continuous motion,
clinical positioning accuracy, or equal soft-tissue thickness everywhere.

```sh
# Offline dependencies in addition to the previous fit: scikit-image and fast-simplification.
python scripts/test-shoulder-girdle-fit.py
python scripts/validate-chest-motion.py --export-pair
node --import tsx scripts/render-lateral-fit-review.ts build/radregistry-source-review/motion-review
```

**Measured outcome:** the full five-angle screen passed. Each pose enclosed
all 44 tested structures at the existing threshold, had no detected
non-adjacent crossings, and stayed within 0.26% of the input signed volume.
The previous 4 mm shell grew 5.9%–6.5% at its two tested endpoints. Average
neighboring-face angle in the shoulder band fell from 5.16° to 3.92° at rest
and from 5.43° to 4.25° raised. Two sub-0.04 mm edge collapses corrected one
sliver at each of 0° and 40° without loosening the degeneracy threshold.
The six synthetic fit tests and full application build passed. The improved
surface is still offline: it does not yet establish interactive pose
continuity or adequate lateral detail behind the heart and diaphragm.

### Lateral chest: find where posterior detail is lost

The comparison holds pose, collimation, 120 kVp, 4 mAs and 180 cm SID fixed.
It traces the registered anatomy normally, then repeats the same rays
without the T8–T12 layers. This isolates the source contribution rather
than drawing a spine or using a clinical image as a texture. T8–T12 are
a useful engineering target for lower-spine visibility; the [clinical
spine-sign study](https://pmc.ncbi.nlm.nih.gov/articles/PMC4628440/) was not
used to set the numerical thresholds.

On the smoother raised-arm skin, the median primary log-attenuation change
from the lower spine was 0.186. The legacy detector left only 0.0072 in the
same rays (no grid) and a grid alone increased it to just 0.0265. The old
scatter approximation sends almost the same scatter contribution through
thick and moderately thick paths, causing a bright veil. The optional
single-scatter approximation attenuates scattered photons along their
remaining path (approximating the path as straight at the same effective
energy). The detector then retains 0.151 median log-attenuation contrast.
The opt-in lateral display expands that dense range and limits single-pixel
noise with a bounded local blend. Collimation, primary transmission, and
the geometry are unchanged. This teaching approximation is not calibrated
dosimetry or a model of all scatter.

| Matched raised-arm comparison, grid off | Legacy | Experimental |
| --- | ---: | ---: |
| Median lower-spine difference, 8-bit grey levels | 1 | 7 |
| Lower-spine rays with at least 3 grey levels of difference | 1,069 | 9,366 |
| Median / 90th percentile absolute display noise | 1 / 4 | 2 / 5 |
| Rays with visible segmental vessel contribution | 3,091 | 13,420 |

The unchanged atlas and rigid DVC/BodyParts3D sources were also compared.
They attenuate substantially more at the tested spine than the raised-arm
fit (median primary log attenuation 7.67 and 9.96 versus 5.52). With the
experimental model/window, median noise meets or exceeds the spine signal
for those sources. A disconnected-ray envelope experiment was also rejected:
the legacy shells represent thin skin (signed volumes about 3.4 and 4.2
litres), not marked solid body envelopes. Their signed skin intervals would
mistake most of the interior for air. The experiment is not shipping
that shortcut or activating the new detector or window in the normal UI.
The raised-arm test still visibly lacks the definition of a clinical
lateral radiograph.

Reproduce on the offline motion-comparison pack, or compare the unchanged
sources with the same diagnostic script:

```sh
python scripts/validate-chest-motion.py --export-pair --out build/radregistry-source-review/detail-posed
node --import tsx scripts/validate-lateral-chest-detail.ts posed
node --import tsx scripts/validate-lateral-chest-detail.ts atlas
node --import tsx scripts/validate-lateral-chest-detail.ts registered
```

### Run the matched lateral pose through the simulator (development only)

The motion screen now exports two optional, complete browser-review packs:
arms down (0°) and arms raised (165°). Each includes the same fitted shell
and registered bones and organs used for projection. The full five-angle
collision and containment screen must pass before writing either manifest.
The loader checks manifest schema, screen constraints, source label, exact
geometry hash and layer registration; it does not authenticate the origin
of a manifest. Use your locally generated artifacts, not files from an
untrusted source.

1. Prepare the DVC/BodyParts3D and MakeHuman inputs as above, then run:

   ```sh
   python scripts/validate-chest-motion.py --export-browser-review --out build/radregistry-source-review/browser-review
   npm run dev
   ```

2. Open the Vite development URL with `?lateralReview=1`. Choose
   **Radiography → Chest → Lateral erect**, then open **Registered chest
   anatomy review (experimental)**. Select `rest-review.bin` and
   `rest-review.json` together, or the corresponding `raised-review` pair.
   Load the candidate, position and expose. **Restore atlas** returns to
   the normal simulator. The experimental lateral detector/display is
   enabled only for the raised-arm pack. These are fixed imported poses,
   not a shoulder-angle control or continuous rig.

3. After building, reproduce the browser comparison:

   ```sh
   node --import tsx scripts/validate-lateral-browser-review.mjs
   ```

   Use `PLAYWRIGHT_CHROMIUM_EXECUTABLE` if running with system Chromium.
   The test checks both room and exposure, mismatch rejection without
   discarding the current pose, atlas restoration and rejection of the
   same review imports in production preview. No generated preview packs
   go into `public/` or the deployment bundle. The review remains
   experimental and does not qualify lateral chest for clinical training.

Chromium exercised the actual exam selector and expose control. For both
imports, the browser's tube-eye occupancy and acquired greyscale pixels
matched their respective reference renderer buffers. Primary attenuation
changed between poses before detector processing. Both 3D views rendered;
the visible room mask increased from 46,688 to 49,338 pixels, and the
acquired detector had 124,503 versus 129,705 attenuating pixels.
Mismatched files preserved the previous pose; atlas restoration and
production rejection passed. Research exposures are not saved as accepted
practice. The production preview still exposes and accepts the default
atlas after rejecting a research pack. Full build and the five-angle
geometry screen passed; the raised pack also passed the lower-spine
ablation test above.

The 3D view still clips the raised limbs in the existing chest display
crop. The demo compares different poses and detector settings, so its
images do not isolate the effect of either change; use the fixed-pose
ablation for detector comparisons. Full arm/forearm display and overhead
clearance, continuous articulation, mobile memory use and clinical
landmark quality remain unqualified.

### Raised-arm room framing and finite receptor clearance

The development-only raised-arm review now keeps the superior part of the
existing positioned mesh in the 3D room. The focused camera fits that
surface and the detector housing with margin, including when the view is
narrow or turned. The normal room camera, tube-eye projection, beam,
detector and mesh used for ray tracing are unchanged. The visible fitted
skin includes the forearms and hands, but the chest source pack still
does not contain their bones. This is not a motion or clinical check.

After producing the same local browser-review packs and building:

```sh
node --import tsx scripts/measure-lateral-room-clearance.mjs
node --import tsx scripts/validate-lateral-browser-review.mjs
LATERAL_REVIEW_MOBILE=1 node --import tsx scripts/validate-lateral-browser-review.mjs
```

The room clearance diagnostic clips every skin triangle intersecting the
finite housing footprint to the housing edges, then finds the nearest
signed depth from its front plane. It reports only the static preset and
the modelled detector housing. It does not assess the tube housing,
overhead rails, ceiling, other equipment, bones absent from the source,
or any intermediate arm paths.

At the default lateral preset, the raised skin extends to 867 mm above
detector centre (versus the old display maximum of 343 mm) and about
2,157 mm above the lowest point of the shell. The finite Bucky screen
found negative separation at both poses: −11.85 mm with arms down and
−2.20 mm with arms raised. These are housing intrusions, not clearance
passes. The old central contact-band placement did not catch them.
This batch does not move or conceal the overlapping surfaces. A subsequent
placement pass should test the entire modelled contact footprint and
re-qualify the radiograph if the patient depth moves. No ceiling or
overhead clearance is implied by the shell height.

Chromium verified both desktop (1280 px) and narrow mobile emulation
(390 px) with a focused view. Each kept the complete upper silhouette
and detector housing in the fitted frame. The tube-eye masks, primary
attenuation, and detector greyscale buffers matched the prior draft
checkpoint for both poses, bit for bit. Production preview still
rejected the local pose imports and could expose with the normal atlas.
The complete application build passed.

### Correct the detector-housing overlap (lateral research only)

The preceding central-band placement remains the initial pose. For the
development-only chest imports, the contact check now clips the skin
triangles to the entire finite Bucky housing footprint. If the closest
point is too near, it shifts the **whole positioned model** towards the
tube only as far as needed to leave a 1 mm numerical margin. Nothing
moves if it is already clear or if the skin misses the housing. This
margin avoids numerical crossings; it is not a clinical positioning
instruction. Patient translation and rotation re-run the check;
collimation and exposure settings do not affect it.

The only changed coordinate is patient depth. Bones, organs and skin
move together before the room, tube-eye, teaching overlay and detector
use those coordinates. The receptor, beam, exposure factors, default
atlas and production import restrictions stay the same. The image can
change slightly because source-to-patient and patient-to-detector
distances changed; this is not an image-space patch.

```sh
node --import tsx scripts/validate-lateral-contact.ts
node --import tsx scripts/measure-lateral-room-clearance.mjs
node --import tsx scripts/validate-lateral-chest-detail.ts posed --detector-contact
```

The mesh diagnostic checks the resulting separation with an independent
polygon clip for both imported poses, at neutral and sampled translations
and yaws. It tests the modelled detector housing, not the tube, ceiling,
overhead rails, patient anatomy completeness or motion between poses.

At the preset the arms-down model moved 12.85 mm and the raised model
moved 3.20 mm, replacing −11.85 mm and −2.20 mm of intrusion with 1.00 mm
of measured clearance. Both passed the independent screen at all 18
pose/position combinations (three yaws and three XY positions per
arm pose). The raised exposure at 120 kVp, 4 mAs, 180 cm SID and grid off
retained a median 7 grey levels of lower-spine signal with 9,405 rays
above the 3-level threshold (prior experimental projection: 7 and 9,366).
Median/90th-percentile noise remained 2/5 grey levels.

The full build passed. Desktop and narrow Chromium matched the corrected
tube-eye, attenuation and radiograph buffers for both imported poses.
Both production previews still rejected the imports and exposed with the
normal atlas. Continuous arm motion and other equipment clearances remain
unqualified.

### Add source-derived radius and ulna to the lateral research pack

The chest pack previously included both humeri but no forearm or hand
bones. Extract all four forearm meshes from the same pinned, hash-verified
Data Value Consulting skeleton as the chest. The per-node credits identify
the radii (`ta2-1210`) as NIH-derived and the ulnae (`ta2-1230`) as
Z-Anatomy/BodyParts3D-derived. The extraction keeps their original world
coordinates, orientation and geometry. The augmented local manifest
records the mesh hashes; the assets and results do not ship.

Placing these bones unchanged in the previous shell failed: only about
94–96% of their vertices were enclosed in the two endpoint poses, with
individual vertices up to 4.8 mm outside. The experimental fit instead
adds a smooth, local allowance of up to 8 mm to the existing fitted
forearm surface near the original bone. It affects 270 vertices in the
unmeshed rest surface and increases the rest shell's volume by 0.27%.
No source bone or thoracic organ is warped to make the fit pass.
Both radius and ulna inherit the **same** rigid shoulder transform as
their respective humerus. They are shared by the room and the line
integral, not extra display-only bones.

```sh
node scripts/import-anatomy-models.mjs
node --import tsx scripts/extract-lateral-forearm-review.ts
python scripts/validate-chest-motion.py --include-forearms --export-browser-review --out build/radregistry-source-review/forearm-review
dir=build/radregistry-source-review/forearm-review
node --import tsx scripts/validate-lateral-forearm-image.ts "$dir"
node --import tsx scripts/measure-lateral-room-clearance.mjs "$dir"
node --import tsx scripts/validate-lateral-chest-detail.ts posed --detector-contact --pose-dir="$dir"
node --import tsx scripts/validate-lateral-browser-review.mjs "$dir"
```

The browser-release gate remains unchanged: only a fully screened local
pair can be imported in development. The augmented screen checks every
unique forearm mesh vertex as well as sampled triangle interiors, alongside
the original chest structures and shell crossing and volume tests. This
does not add elbow flexion, pronation/supination, hand bones, continuous
motion qualification, or clinical validation.

The augmented pack enclosed all 5,636 unique forearm vertices and passed
the sampled surface and collision gates at 0°, 40°, 80°, 120° and 165°.
Arm tests preserved distances between the humerus, radius and ulna
within 0.0002 mm. Suppressing only the new bone layers removed
measurable primary attenuation in 751 detector rays with arms down and
none with arms raised. Eighteen detector clearance checks still passed,
and the raised exposure retained the 7-grey-level lower-spine signal
(9,404 rays at the tested visibility threshold). This qualifies the
geometry of the experimental packs, not the simulator for clinical use.
The full build and desktop and narrow Chromium browser checks passed,
including identical desktop/mobile test exposures and production
rejection of the research imports. The previous packs without forearm
bones remain supported for comparison.

### Elbow flexion: landmark hinge and contact check (offline research)

The fixed lateral chest packs carry the radius and ulna with the shoulder
but do not articulate the elbow. This experiment builds a mirrored hinge
from the pinned DVC humeral epicondyles (landmarks 1207 and 1209). The
forearm bones rotate rigidly as one segment and the skin transition uses
a smooth angular blend around the same pivot. The elbow bend is applied
before the shoulder carries the entire arm, so the elbow coordinates are
not recomputed in the room camera. Three fast tests cover the mirrored
axis sign, forward direction, neutral pose and skin blend.

After preparing the same local, hash-verified chest and forearm inputs:

```sh
python scripts/test-chest-elbow-flexion.py
python scripts/validate-lateral-elbow-flexion.py --contact-only
python scripts/validate-lateral-elbow-flexion.py --angles 0 30 60 90
```

The contact diagnostic checks for new forearm vertices inside the closed
humeral mesh after the bend. This is a sampled intrusion check, not a
claim of fully validated joint biomechanics. Neutral already contains
one left ulnar vertex in the humerus; the screen detects new intrusion
relative to that unchanged baseline. This simple hinge adds 10 vertices
on each ulna at 30°, and 20 left / 22 right at 60°. Neither radius
intrudes at the tested angles. The script therefore returns a nonzero
code when the tested flexion range fails, even if the rendered skin
would look plausible. It does not write browser import metadata. A
source-derived joint fit that clears the ulnar articulation is needed
before a room control or acquisition setting is enabled.

The distinction matters in this model: both shoulder positions (0° and
165°) and all four elbow angles passed the outer-shell containment and
crossing checks, including all 5,636 forearm vertices. Both neutral
controls passed the full sampled gate. All six nonzero bends failed
the humeral intrusion check, so no nonzero elbow pack was exported.

### Elbow flexion: two-section surface axis (offline research)

This follow-up replaces the epicondyle-to-epicondyle line for the
experiment only. The [two-section anatomical axis method](https://pmc.ncbi.nlm.nih.gov/articles/PMC4818897/)
informed the approximation, not the input data: both circles are fitted
directly to the licensed, registered humeral mesh. Sections at |x| =
217 and 233 mm on this pinned DVC specimen sample the trochlear and
capitellar regions. Their distal arcs are sampled at uniform angles,
alternating fit and withheld rays. The report includes radius, withheld
arc residual, and adjacent-section sensitivity at ±1 mm. Those withheld
rays check the fit to one surface, not independent clinical data. There
is no pose-dependent bone translation, independent CT image or change to
the forearm's neutral alignment.

```sh
python scripts/test-chest-elbow-surface.py
OPENBLAS_NUM_THREADS=1 python scripts/validate-elbow-surface-hinge.py
```

With the same source preparation as above, the comparison uses both
axes on the same registered bones every 5° through 90°. It retains the
all-vertex check and additionally tests vertices and triangle centres
in both directions within a fixed neutral joint region. The inverse
transform tests the moved humerus against the static forearm surfaces
without remeshing. The report distinguishes new overlap from worsening
of an overlap already present at neutral, and records penetration depth
and a near-surface gap percentile. These sampled checks do not prove
continuous or exhaustive contact. The command writes only a local
research JSON report and never emits anatomy, browser data, or
production controls.

On the pinned source, the candidate pivot moved about 11.1 mm and the
axis changed by 11.7°. The withheld radial residuals were 0.70 mm for
the trochlear section and 0.79 mm for the capitellar section. The
largest all-vertex count fell from 46 to 2 across both arms. The
largest sampled penetration in either direction fell from 9.01 mm
(at 80°) to 0.98 mm (at 90°). Both methods leave the neutral bones
unchanged. The candidate's first reverse-direction failure was at
25°; at 30° the original one-way test found zero new vertices, but
the expanded screen found four new humeral samples inside the two
ulnae. Neither test qualifies the hinge for use. The surface comparison
returns code 2 on this source, and elbow flexion stays disabled.
The next experiment should resolve the remaining articular contact,
including proximal-ulna alignment or constrained joint motion, rather
than relax the intrusion screen or move the bones arbitrarily apart.

### Elbow flexion: direct surface-crossing localisation (offline research)

A point test can miss two intersecting triangle faces. This additional
check compares the same registered humeral, radial and ulnar triangles
at every integer degree from 0° through 90°. It uses a bounding-box
index and evaluates strict edge/face intersection in both directions.
The JSON records affected face pairs and bounds of the humeral patch
in source coordinates so the fit can address the local joint surfaces.

```sh
python scripts/test-chest-joint-crossings.py
OPENBLAS_NUM_THREADS=1 python scripts/validate-elbow-triangle-contact.py
```

The neutral left ulna/humerus already has six crossing face pairs.
The first changed pair at 2° for the two-section hinge is relative to
this pre-existing overlap, on the same humeral faces. The left patch
first reaches an additional humeral face at 7°. Neither result alone
identifies a separate new contact region.
The right ulna is clear at neutral and first crosses at 17° with the
surface hinge (4° with the landmark hinge). Neither radius crosses
at any sampled angle. The candidate still fails and the script returns
2. The left neutral overlap must be resolved in the source registration
before qualifying articulation, rather than pardoned blindly by
subtracting a count. A remaining issue is maintaining contact through
right elbow flexion.

Face counts depend on tessellation, and changes in pairs are not
necessarily distinct penetration sites. This finds strict non-coplanar
surface crossings, not pure touching, coplanar overlap, enclosed
volumes without crossing, or crossing between sampled angles. It
complements the bidirectional containment checks above. It neither
modifies the posed anatomy nor produces an importable pack.

### Neutral elbow: separate a whole-bone offset from the source surface

```sh
python scripts/test-chest-elbow-neutral.py
OPENBLAS_NUM_THREADS=1 python scripts/audit-elbow-neutral-registration.py
```

The offline audit crosses the native and reflected meshes in one
coordinate frame without changing either bone's scale. The native left
ulna produces six neutral face intersections against either humerus;
the reflected right ulna produces zero against either humerus. Both
ulnae have only 300 faces. A second control fits proper rigid motion
using reciprocal matches on the shaft, excluding the whole joint and
wrist. Across three match limits (0.25, 0.60, 1.00 mm) the fitted elbow
landmark shifts only 0.046–0.090 mm. Applying the fit to the native
surface leaves all six intersections; applying its inverse to the
reflected control leaves zero. This implicates the local registered
left-ulna surface rather than a simple global rigid offset, but does
not identify the anatomical ground truth of that surface.

On the unchanged surface hinge, the reflected control still first
crosses at the sampled 17° position. It is not a proposed replacement,
and the audit only emits a local JSON report. A better-resolved,
license-checked native ulnar joint surface should be evaluated against
this neutral control before considering any change to articulated
motion, projection or the shared patient model.

A source screen also verified the Git LFS SHA-256 and byte size of the
two left-ulna BodyParts3D 4.3 archive-mirror objects (FMA23468,
FJ3286 and FJ6396, pinned archive mirror revision
`fd527e6f4daf732fd814314d9257df5877b844bc`). Both contain 824 triangles,
but neither is watertight, so neither passes the prerequisite for
the current containment test. Do not substitute them or automatically
seal openings in the joint. No downloaded data are included here.
The mirror's licence notice and the [current DBCLS licence notice](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html)
differ; confirm the applicable asset terms before redistribution.

### Higher-detail NIH 3D left ulna: offline donor screen

The candidate is [Ulna_Human Skeleton, 3DPX-016810](https://3d.nih.gov/entries/16810)
by My Segmenter (CC BY 4.0). The [companion radius, 3DPX-016811](https://3d.nih.gov/entries/16811)
has the same attribution and licence. The audit uses the version-3
left STL files, file IDs 1057938 and 1057916. Save them as
`nih-ulna/left-v3.stl` and `nih-ulna/radius-v3.stl` below the same local
research input directory. The code pins their SHA-256 values and checks
triangle counts and closed, oriented single-body topology. No NIH files
are committed or deployed.

```sh
python scripts/test-chest-elbow-donor-registration.py
OPENBLAS_NUM_THREADS=1 python scripts/audit-nih-ulna-donor.py
```

Fit one proper rotation, translation and isotropic scale from the
companion radius to the existing radius. Apply that transform unchanged
to the NIH ulna; neither the ulna shape nor the humeral contact was
used in the fit. Separate radius samples measure the quality of the
registration in both directions. Compare neutral crossings and
containment, then run the same left humeral hinge at 5° increments.
The code emits a local JSON report only, not an import pack.

The 55,952-face donor passed topology. The shared scale was 0.9473;
held-out radius median surface gaps were 1.06/1.07 mm, with
95th-percentile gaps of 3.61/4.38 mm. These residuals limit the fit to
research, not an exact joint registration. At neutral, the candidate
had no sampled humeral or radial crossings or contained bone vertices
in either direction, and all 27,978 donor vertices were inside the
existing posed skin. On the unchanged hinge it was clear at every
sample from 0° to 25°, but crossed at 30° and at each later sample
through 90°. The comparison supports further joint fitting, not a
mesh replacement or an elbow control. Counts should not be compared
directly to those for the 300-face source because tessellation differs.

### Bounded elbow contact track: translation alone is insufficient

This offline experiment retains the same research NIH left-ulna
registration and the surface-fitted humeral axis. It looks for the
shortest shared radius/ulna correction in the plane normal to that
axis. It uses nearby surface constraints at 10° keyframes, with a
1.5 mm radial travel cap, no movement along the axis and no change
to neutral. There is no independent bone movement or rescaling.
The quantitative cap is an experimental assumption, not a clinical
threshold. Linear interpolation never crosses a failed keyframe.

```sh
python scripts/test-chest-elbow-contact-track.py
OPENBLAS_NUM_THREADS=1 python scripts/audit-elbow-contact-track.py
```

The 5° check includes angles excluded from fitting, independent ulna
surface samples, the full strict triangle test on both forearm bones,
and a near-joint gap percentile relative to neutral. The latter is a
guard against obvious separation, not a cartilage model or proof of
anatomical contact. The candidate passes the same 0°–25° samples as
before. At 30°, a 0.70 mm correction reduces crossing pairs from 63
to 13 despite no penetrating holdout points. The full surface check
therefore still fails. The solver did not find a correction within its
constraints at 40° through 90° keyframes and did not bridge them.
The command returns code 2 and writes only a local research report.

Rather than increase the translation limit to force the joint clear,
a future experiment needs a genuinely contact-guided rotation or an
anatomically coherent set of elbow bones. Do not export these poses to
the room or simulator. Skin under corrected flexion, continuous
collision freedom and a right-side donor have not been qualified.

### Bounded elbow contact track: coupled rotation and translation

The next experiment adds a small shared rigid rotation about the
surface-fitted hinge pivot, limited to 3° in the plane normal to the
primary hinge axis. It retains the 1.5 mm translation cap and exact
neutral pose. Both corrections act on both forearm bones, never
independently. These are engineering bounds for this comparison,
not anatomical range-of-motion thresholds.

```sh
python scripts/test-chest-elbow-rolling.py
OPENBLAS_NUM_THREADS=1 python scripts/audit-elbow-rolling.py
```

Both the translation-only and rolling variants train on the same
proximal donor vertices at 10° keyframes. They are scored at 5°
intervals against strict triangle crossings in both bones and a
different, area-weighted sample of the donor ulna. The report also
checks that a candidate does not worsen the near-joint gap beyond
the previous cap and measures wrist deviation from the base hinge.
No geometry is exported; this is a sampled numerical comparison,
not proof of continuous contact or clinical positioning fidelity.

On the pinned left donor the validated sampled range did not change.
Both variants cleared sampled bends through 25°, both left 13 ulna
crossing pairs at 30°, and neither returned an admissible correction
at keyframes 40°–90°. At 30°, the rolling solution used 0.23° of tilt
and 0.69 mm of translation, and moved the wrist 1.26 mm from the
base hinge. The tilt did not buy any clearance. The command returns
2. The next useful elbow step is a matched humerus/radius/ulna set
from a verified shared source, rather than another small correction
to this mixed-source approximation.

### Native NIH left-arm assembly source screening

[NIH 3D 3DPX-016807 v3](https://3d.nih.gov/entries/16807), by My Segmenter,
provides a whole left arm assembled in a common source frame, listed as CC BY.
Screened STL output 1058070, not the individual print exports concatenated
from different frames. At SHA-256
`4e683602d1ef86d9a6a0eeb10c619f605eef2020f5e6509ba4319144febf4365`,
it contained 476,412 faces in 32 edge-connected components. Three closed
components uniquely match the face counts of the independently published
[left humerus](https://3d.nih.gov/entries/16809),
[left radius](https://3d.nih.gov/entries/16811) and
[left ulna](https://3d.nih.gov/entries/16810). The independent exports are
not interchangeable: sorted edge distributions fail a single-scale equivalence
check for all three. Keep the original assembled relative coordinates.

A triangle collision test found no intersections for the three candidate
pairs at the published assembly pose. Minimum native coordinate separation
was 0.390 (humerus/radius), 1.205 (humerus/ulna) and 1.427 (radius/ulna).
Those are source units, not a verified physical joint-space measurement.
This is only a source-screening pass. No source anatomy was integrated; the
material and skin fit, physical scaling, anatomical axes, intervention-free
registration and intermediate/full bend collision gates still need testing.

Reproduce offline with numpy, scipy, trimesh and python-fcl. Save the first-party
STL files below using the names in `scripts/audit-nih-native-left-elbow.py`;
the script validates input SHA-256 values before processing:

- `upper-left.stl`: [NIH assembly STL 1058070](https://3d.nih.gov/api/submissions/33657/runs/6d3eb2d1-23e6-4408-8319-bcb76098bfd8/output-files/1058070).
- `left-humerus.stl`: [NIH STL 1057850](https://3d.nih.gov/api/submissions/33659/runs/e387e783-3392-49d6-98e9-fec7befac454/output-files/1057850).
- `left-radius.stl`: [NIH STL 1057916](https://3d.nih.gov/api/submissions/33661/runs/483b3f23-5677-4af3-b3fb-0b78e1851842/output-files/1057916).
- `left-ulna.stl`: [NIH STL 1057938](https://3d.nih.gov/api/submissions/33660/runs/af262d2f-d332-45ec-9c8d-d8ae3a8143b8/output-files/1057938).

Run `python scripts/audit-nih-native-left-elbow.py INPUT_DIRECTORY`. No
model files should be added to the repository as part of this screening.

### Native NIH elbow: intermediate flexion screen

The screened [native assembly](https://3d.nih.gov/entries/16807) is
non-intersecting as supplied. It is not documented as equivalent to a
clinical zero-degree elbow. Scanned 0–90 degrees **added rotation** in
one-degree steps, with the radius and ulna moving together in both
directions. The neutral assembly, bone surfaces and relative forearm
alignment were unchanged. Only whole rigid rotations were applied.

The baseline axis follows the proximal forearm's transverse direction.
A second axis uses two distal-humerus surface arcs, inspired by the
[capitellum/trochlea axis methodology](https://pubmed.ncbi.nlm.nih.gov/12793560/).
Section centers were selected from the pinned native geometry, not from
collision outcomes, and the arc fits were checked with withheld angular
samples. The central fit had 0.18 and 0.85 native-unit held-out arc RMS;
its axis was 40.2 degrees from the simple transverse reference, which
reinforces that the hand-selected sections are a research approximation.

The anterior-direction transverse reference first intersects the ulna
and humerus at 9 degrees added rotation. The central two-section axis
moves first intersection to 24 degrees. Nearby sections (each translated
by -1 or +1 source unit across the humerus) first intersect at 16 or 52
degrees respectively. The +1 pair clears the 90-degree endpoint while
still intersecting at 29 intermediate or final sampled poses; the 90-degree
endpoint alone would therefore be misleading. None qualifies for
articulation in the simulator. Reverse-direction scans also intersect.
A regression verifies that a middle-of-motion collision is detected
even when both endpoints are clear.

Run `python scripts/test-nih-native-left-elbow-flexion.py` and
`python scripts/audit-nih-native-left-elbow-flexion.py INPUT_DIRECTORY`
using the pinned assembly described immediately above. Exit 2 means the
central two-section motion trial found contact. No source files, model
assets, production X-ray settings or runtime paths changed.

Next: do not retune the axis to the 90-degree endpoint. Look for
independent measured elbow transforms or defensible per-pose constraints.
The separately published [CC BY 4.0 shoulder elevation motion dataset](https://zenodo.org/records/7542069)
is a candidate for an offline shoulders-up check if elbow motion work is
blocked; it does not supply elbow motion or a replacement X-ray patient.

### Arms-up chest: measured shoulder movement check

The focused elbow literature search found measured motion studies, but not
downloadable per-pose bone transforms suitable for the present elbow
registration (e.g. the [4D-CT study](https://doi.org/10.1186/s12891-022-05102-5)
makes its data available by request). No outreach was made. Do not retune
the fixed elbow hinge to the 90° endpoint.

For the independent shoulder milestone, used Aliaj et al.'s
[forward elevation measurements](https://doi.org/10.5281/zenodo.7542069),
v4, CC BY 4.0, offline. The audit reads only the arm/scapula and torso
motion CSVs, frame bounds, and the optical-to-biplane rotation from the
published archive. It aligns optical torso and biplane bone rotations,
uses the first rising elevation crossings, and evaluates the model at
the same actual long-axis humeral elevation using the existing registered
bone. Median and interquartile range are across participants, not frames.

| Humeral elevation | Measured scapular rotation relative to 45° baseline (median, IQR) | Draft, right | Participants bracketing both angles |
| --- | ---: | ---: | ---: |
| 60° | 5.6° (4.9–6.3°) | 2.8° | 20 |
| 90° | 16.5° (14.5–18.5°) | 9.1° | 20 |
| 120° | 26.8° (24.4–30.3°) | 14.8° | 20 |
| 135° | 33.2° (30.3–35.7°) | 16.9° | 20 |
| 150° | 36.8° (33.4–41.6°) | 18.2° | 10 |

The left draft gives essentially identical magnitudes. The draft
under-rotates the scapula throughout the measured comparison; at 135°,
it provides about half the observed median rotation. Only one reference
participant brackets 165° and the draft does not reach that actual
source humeral elevation, so no cohort conclusion is drawn there.
This compares net 3D rotation, not the decomposition into specific
anatomical axes, and forward elevation is a proxy, not a clinical
lateral-chest pose or a replacement for pose-specific validation.
The dataset does not measure the clavicle.

Run `python scripts/test-lateral-shoulder-motion-reference.py` and
`python scripts/audit-lateral-shoulder-motion-reference.py DATABASE_ZIP`
from the repository root after preparing the hash-verified DVC chest
pack as described above. The SHA-256-pinned v4
[database.zip](https://zenodo.org/records/7542069/files/database.zip?download=1)
is read without extracting participant files. No reference data, new
patient meshes or runtime changes are included. A subsequent candidate
must use anatomically aligned axes and still clear the existing bone,
skin and detector-contact checks, then improve the matched lateral
radiograph before it can ship. Do not multiply the current single-axis
rotation by a population ratio and call it calibrated motion.

### Geneva shoulder cross-check: the clavicle also needs coupled motion

Used three native flexion archives (two donors, including a bilateral pair)
from Moissenet’s [Roboshoulder v4](https://doi.org/10.5281/zenodo.21102041),
CC BY 4.0. These are robot-driven cadaver poses, not normal active
motion. The Utah dataset above stays the primary active-elevation
reference. Only the precomputed angle CSVs were read for this audit;
no participant meshes, raw recordings or external toolbox code were
imported or committed.

The publisher's dataset description specifies intrinsic Y–X–Z for
the scapulothoracic and sternoclavicular orientations. The data
producer's [export convention](https://github.com/fmoissenet/BLAB_Roboshoulder_toolbox/blob/a7a5e2f139d69bab64443cdc3d37597535f959e7/ComputeKinematics.m)
also distinguishes the scapula's second-angle sign and left-side
angle corrections. The new audit checks the three rotation headers in
sequence, reconstructs each proper rotation independently and brackets
each recorded ascent separately. It reports net thorax-relative rotation
from 45° matched humeral elevation; it never extrapolates beyond the
recorded excursion. Repetitions are summarized within each shoulder,
not pooled as independent subjects.

| Shoulder | Recorded humeral elevation | Scapula net rotation at 120°, median of repeats | Clavicle net rotation at 120°, median of repeats |
| --- | ---: | ---: | ---: |
| RS001 left | 31.7–124.0° | 35.5° | 27.8° |
| RS001 right | 31.4–124.9° | 34.5° | 29.2° |
| RS002 left | 19.3–128.5° | 29.1° | 19.6° |
| Draft, either side | ≈9.9–159.6° | 14.8° | 6.4° |

Each shoulder has three rising repetitions at 120°. None reaches
135°, so this cohort cannot validate the final raised pose. A fixed-axis
approximation inferred from 45–90° still leaves a median orientation
residual at held-out 120° of 2.8–7.1° (scapula) and 3.4–5.5° (clavicle),
even after optimally adjusting its rotation magnitude. This is a
source-specific mechanics warning, not an active population target;
do not set draft angles directly to these cadaver-derived magnitudes.

Reproduce with `python scripts/test-geneva-shoulder-coupling.py`, then
`python scripts/audit-geneva-shoulder-coupling.py PATH/RS001_L.zip PATH/RS001_R.zip PATH/RS002_L.zip`
after staging the same SHA-verified DVC chest pack. The syntax, source
checksums, three synthetic checks and nine elevation sweeps passed.
The next candidate should retarget anatomically defined rotations from
the active reference and use Geneva as a secondary check of motion
coupling. It must independently pass skin/clearance and matched lateral
exposure review. No runtime or release changes.
