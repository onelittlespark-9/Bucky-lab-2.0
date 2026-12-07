# Recovering contrast in OM and OM30 exposures

The [shared facial surface](facial-shared-surface-review.md) stays unchanged.
The registered geometry already produces meaningful primary attenuation
differences around the orbits and maxillae. A comparison of bone-only,
soft-tissue-only and full projections showed that the detail was present
in the primary X-ray paths. It was being flattened at the detector, not
lost by the skin mesh or cured by a sharper display filter.

The legacy scatter approximation adds a broad term proportional to
`1 - exp(-tau)`, where tau is the optical depth. Through a thick part of
the head the primary beam becomes very weak, but that term can still
stay large. For Facial bones only, select the existing transmitted
single-scatter teaching model, proportional to `tau * exp(-tau)`, which
accounts for attenuation along the outgoing path in this approximation.
No processing curve, positioning, asset, detector geometry or exposure
setting is changed. This is not a calibrated scattering or dose model.

## Matched detector samples

Measured on fixed mirrored 5 × 5 pixel samples in the same 18 × 24 cm
field, the same 45° head extension, SID, beam angle, exposure settings
and expected detector response (before individual noise draws). Values
are separation in 8-bit display levels, across the two sides.

| View and sample region | Legacy | Transmitted scatter |
| --- | ---: | ---: |
| OM periorbital | 2.3–2.5 | 16.6–17.5 |
| OM maxillary region | 3.2–3.4 | 40.0–40.6 |
| OM30 periorbital | 21.4–21.8 | 58.4–58.9 |
| OM30 maxillary region | 6.0 | 57.8–58.0 |

These spatial comparisons test contrast already present in the registered
ray path. They do not certify exact orbital floor, maxillary sinus walls
or fine petrous ridge anatomy. The same field mask, primary attenuation and
primary detector counts are byte-identical across 25°/45° head extension and
45° with ±12° yaw, including cropped-field trials. Outside the field no
scatter or displayed values change. The actual workspace changes the
exposure in both projections, but the room and tube's-eye images stay
byte-identical at 390 px and 1280 px. Cervical AP and shoulder AP positioning
and acquisition remain byte-identical.

## External comparison and remaining limitations

An independently acquired [occipitomental radiograph by Ptrump16](https://commons.wikimedia.org/wiki/File:Paranasal_sinuses_radiograph_occipitomental.jpg)
([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)) was viewed
as a qualitative reference only. It was not registered to the simulator,
used as projector input, committed or embedded in the app. The acquired
image delineates the lower orbital walls and the separate maxillary cavity
boundaries more distinctly than the improved simulation. No exact matched
OM30 reference or clinical calibration is claimed. Full sinus and orbital
tissue segmentation, differential central-ray centring, and clinical
comparison remain separate gates.

Run `node --import tsx scripts/validate-facial-detector.ts` (also in the
build; optionally set `FACIAL_DETECTOR_EVIDENCE` for matched simulated PGM
frames). To verify actual output and unchanged positioning:
`FACE_DETECTOR_ONLY=1 FACE_BASELINE_DIST=/path/to/baseline-dist node scripts/validate-facial-browser.mjs`.
