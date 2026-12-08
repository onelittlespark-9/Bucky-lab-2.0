# Horizontal-beam lateral hip: positioning exercise

Open **Radiography → Adapted views → Horizontal-beam lateral hip**, also
available from the Hip category and findable by searching “lateral hip”,
“cross table” or “Danelius–Miller”. It is deliberately separate from the
ordinary AP hip examination and does not create an exposure or add practice
credit. The [University of Missouri clinical preceptor reference](https://umsystem.pressbooks.pub/proceduresrev/chapter/hip/)
describes the cross-table technique: supine patient, the unaffected leg clear
of the path, a horizontal central ray and an upright receptor aligned with
the femoral neck. This is a model for geometry practice, not a trauma protocol.

- Select the left or right side. Both use the bilateral, pinned atlas from
  AP hip; neither the femur nor the patient is mirrored or replaced.
- Move the reference patient and trolley together laterally, head-to-foot,
  vertically, or rotate the trolley in plan. The tube and detector stay put.
- Independently change tube height, longitudinal position and horizontal
  aim, and detector offset, height and angle around the vertical axis.
- Follow the actual ray in the overhead diagram and the central-ray hit
  on the upright detector surface. The numbers report miss at the model's
  estimated femoral head, miss at detector centre, receptor incidence and
  estimated neck-plane error. “Show centred example” supplies a reachable worked geometry. It does not
  certify a clinical positioning protocol or imply clearance.
- The overhead skin and detector preview use the same source envelope and
  trolley transform. The detector preview (now visible beneath a transparent hit marker overlay) is perspective-projected from
  the selected focal point, not an AP image turned on its side. It is
  not a radiograph or a collimator footprint.

The installed Hip pack has two femora but no tibiae or other lower-leg
bones, and its derived skin is a single rigid envelope. The pinned upstream
atlas does contain bilateral patellae, tibiae and fibulae, but its landmark
index does not label either femoral head and provides tibial landmarks only
on the left. Adding the structures alone would not provide bilateral
registered joint axes or skin motion.
## Central-ray obstruction check

The centred example reaches the estimated femoral head and detector centre
perpendicularly on both sides. Despite that alignment, the actual horizontal
ray intersects the opposite native femur before reaching the hip. For the
default left setup the first surface crossing is at (-114.09, 871.19,
-231.00) mm in room coordinates; the right counterpart is (114.09, 871.19,
-231.00) mm. The exercise now shows the crossing in the overhead view and
names the obstruction rather than merely showing four zero alignment errors.

The same finite ray from the focal point to the detected panel hit is
tested against the opposite femur's actual registered triangles and a
50 mm simplified rigid trolley deck. Both inherit the one current trolley
transform. Raising the default deck from 760 to 900 mm intercepts
the ray instead; at 970 mm neither tested surface intercepts, although the
target is now misaligned. A ray that misses the panel is reported as
unchecked. This checks only the central ray and only those two objects;
neither a clear full field nor a safe pose is implied. The first surface hit
is not attenuation or thickness. No chest, CT, hip pose or acquisition path
is altered. Geometry regression compares the native hit with an independent
world-space Three.js triangle intersection; browser checks confirm the overlay
does not hide the rendered skin and include both
sides, deck crossings and off-panel state at 390 and 1280 px.

The atlas cannot safely elevate the unaffected leg or reproduce unobscured
cross-table anatomy. Remaining gates: registered hip/knee articulation with
soft-tissue and table clearance, anatomically labelled femoral neck and
acetabular coverage, a shared true horizontal-beam acquisition, matched
images and clinical teaching validation. The existing AP hip remains active.

Build tests verify both native sides, a reachable demonstration, the
horizontal ray, vertical detector, ray-plane intersection and centring,
intentional misalignment, and independent equipment transforms. Browser
checks verify both sides, keyboard and phone-size trolley controls,
matching patient preview changes, and no exposure or credit. The AP
hip browser control starts closed and retains ordinary exposure and review.

See the [offline joint-source review](adapted-hip-joint-source-review.md)
for the bilateral candidate centres and the fixed-hinge collision that
keeps leg motion out of this exercise.
