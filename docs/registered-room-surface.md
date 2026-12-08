# Registered patient surface in the radiography room

The positioning room normally shows the patient's exterior. **Anatomy display** lets the learner show the underlying structures deliberately; the opacity and display choices do not change the exposure.

The abdomen, pelvis, AP/lateral lumbar spine, AP/lateral thoracic spine and AP/lateral cervical spine use the registered regional density source (TotalSegmentator s1397 / PyVista, CC BY 4.0). The optical exterior comes from the same source geometry and uses exactly the same rigid transformation as current density integration, including the existing detector contact offset. An exterior-only flood prevents enclosed air from looking like an external skin hole in a slice; connected outside spaces, the legacy positioning/contact geometry and the detector density samples are untouched. A bounded, shared-corner smoother reduces voxel edges without separating triangle boundaries. Both positioning views interpolate the skin lighting; neither applies it to the synthetic radiograph.

The 3D room also uses an interpolated surface from the full available s1397 source. It shows the surrounding torso, head and upper limbs where captured rather than exposing the regional processing cut. Lower limbs and portions of the upper limbs are not fully captured. Only the 3D room uses this contextual surface. The tube’s-eye and detector still use the selected regional crop, as does internal anatomic display. The cached exterior contains geometry only, not CT intensities, and is checked against the exact five regional density assets. Both optical surfaces follow the same rigid patient transform and original contact offset. This change neither invents a complete patient nor articulates the density source: current limitations include pelvic leg rotation, lumbar lateral leg flexion, thoracic lateral arm position, and cervical neck positioning. Odontoid open mouth uses a different source and is still positioning-only. Articulated limb envelopes and registered chest skin use the same opaque default and surface-lighting interpolation but do not use the density-specific smoothing algorithm.

## Checks

- `node --import tsx scripts/validate-abdomen-density.ts`: checks the registered packs, shared pose, preserved contact, regional radiographs, source movement, and internal-versus-exterior air handling.
- With the app running, `BUCKY_BASE_URL=http://127.0.0.1:4173 node --import tsx scripts/validate-room-anatomy-browser.mjs`: covers all catalogue entries in a mobile viewport and exercises both optical views and the anatomy toggle for the registered regions. Captures visual evidence, not clinical qualification. `ROOM_EXAM_FILTER` optionally filters projection IDs and `ROOM_EVIDENCE_PATH` changes the output directory.
- After a stamped build, `node --import tsx scripts/capture-projection-evidence.mjs` records separately the default room, tube's-eye positioning and actual detector radiograph for every catalogue entry. Pass projection IDs for a subset. Set `BUCKY_BASE_URL` to compare a specific build and `BUCKY_EVIDENCE_DIR` to keep separate before and after folders. The manifest records the anatomy source, preset technique and field, SHA-256 images, and positioning-only limitations. This is a repeatable visual review input, not a clinical sign-off.

## Cross-region observations requiring geometry work

- Ankle AP/mortise and lateral forearm show artificial gaps at transitions between parts of the synthetic limb envelope; validate the envelope around the joints against the same posed skeleton and attenuation geometry.
- AP hip shows disconnected pelvis/limb surface components. Several extremity views clip proximal or distal context in the room. Distinguish cropping of the source from camera framing before changing either.
- The rigid spine sources retain their original neck and arm positions. Check the intended projection-specific pose before any image-quality sign-off.

The room test requires the checked exterior asset from a normal build. It verifies that the model fits, orbits, and goes back to the same framing. Contextual tabletop equipment is a longer visual top aligned to the same receptor plane; no detector housing or beam geometry is changed.

The contextual pack now uses the same anterior/posterior depth axis as
the regional source. See [signed depth validation](density-room-depth-registration.md)
for the v2 pack, matched positioning comparisons and remaining
table/receptor clearance limitations.
