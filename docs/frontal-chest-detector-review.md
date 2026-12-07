# PA/AP chest: recover existing lung and diaphragm detail

On the default registered DVC/BodyParts3D PA and AP chest exposures, the
legacy detector added a broad scattered-photon estimate proportional to the
amount removed from the primary beam. For dense rays it often overwhelmed
the surviving signal, most visibly in the standard non-grid AP example.
The anatomy had branch detail, but the detector output largely hid it.

Use the simulator's existing transmitted single-scatter approximation for
these two registered frontal views only. It accounts approximately for loss
after scattering, rather than treating every candidate interaction as a
photon reaching the detector. It keeps the same scatter strength, masks,
grid transmission, primary spectrum, noise mechanism and chest display
curve. The actual internal geometry and primary detector counts remain
unchanged. The lateral chest, other chest sources and unrelated projections
retain their previous detector routing.

Measured at the standard exposure and open field on the pinned source
(8-bit rendered grayscale differences, not clinical measurements):

| View | Central chest-to-lung contrast | Basal lung-to-subdiaphragmatic contrast | Source-branch pixels with ≥2 levels of visible signal |
| --- | ---: | ---: | ---: |
| PA erect | 38.2 → 64.1 | 40.0 → 71.4 | 14,321 → 16,201 of 18,408 |
| AP | 8.5 → 56.5 | 12.5 → 60.1 | 7,353 → 15,969 of 18,135 |

The branch test isolates only the existing named segmental arterial and
venous layers, using identical deterministic detector settings with
quantum noise disabled. It is not a claim that new vessels were added.
Cropped plus rotated checks hold primary ray integrals, primary counts and
field masks exact, and all unirradiated pixels remain at the fixed dark
value. The paired production-browser captures at 390 and 1280 px keep
both positioning previews and the lateral chest/Shoulder AP exposures
byte-identical, preserve laterality, and confirm the contrast reset works.

The comparison is between simulated images, not a calibrated scatter or
clinical validation study. The source remains rigid and does not represent
all fine peripheral markings, motion, realistic AP patient support or
every contour visible on acquired images.

A separate unshipped hypothesis was to use oriented intervals directly on
the complete registered skin. The single connected skin surface encloses
about 4.20 L and behaves as a thin shell, not a solid body. Direct
intervals removed material on about 146,000 of the 150,500 nominal PA
rays, including the middle of the chest. Do not substitute that method for
the current body path; future gap handling needs an independently checked
outer-envelope fill that keeps genuine air between limbs.

Reproduce with `node --import tsx scripts/validate-frontal-chest-scatter.ts`
on the staged, verified assets, then use
`CHEST_SCATTER_BASELINE=/path/to/parent/dist node scripts/compare-frontal-chest-scatter.mjs`
after building both versions with matching assets.
