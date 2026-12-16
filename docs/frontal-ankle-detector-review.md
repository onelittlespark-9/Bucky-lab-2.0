# Preserve acquired detail in ankle AP and mortise

The PA chest and ankle positioning work are separate. This change uses the
existing, source-registered left ankle. It does not move, thicken, remove or
texture bone, change the field, or introduce another image or volume as the
source. The AP and mortise positions are the same as the released baseline.

## Reproduced loss

The old broad scatter term treated attenuation removed from the primary beam
as scatter available at the panel, without accounting for attenuation after
the interaction. Through overlapping ankle and foot paths this produced a
nearly constant scatter pedestal. Post-processing the same compressed
detector signal did not recover the missing separation. The primary ray
still contained it. Route AP and mortise to the existing educational
transmitted-single-scatter approximation; keep the lateral and other
unqualified regions on their existing routes. Position Fix uses the same
route for mortise. Its deterministic example still disables quantum noise.

For the same native posed rays, 180 × 240 mm detector, centred 160 × 204 mm
field, 110 cm SID, 60 kVp, 3 mAs and no grid:

| Projection and detector sample | Primary log separation | Expected with old scatter | With transmitted scatter | Display grayscale separation (old → new) |
| --- | ---: | ---: | ---: | ---: |
| AP, joint-level dip | 0.689 | 0.149 | 0.514 | 9.3 → 12.7 |
| Mortise, joint-level dip | 0.793 | 0.193 | 0.615 | 12.6 → 15.3 |
| AP, denser foot paths | 1.652 | 0.053 | 1.221 | 3.2 → 27.2 |
| Mortise, denser foot paths | 1.681 | 0.053 | 1.233 | 2.8 → 27.8 |

The sample windows are small and tied to this model and acquisition. They are
not clinical landmarks, diagnostic criteria, calibrated scatter fractions or
dose estimates. The corrected noisy images have a less uniform forefoot and
can look grainier where fewer photons arrive; exposure-dependent noise is not
removed or replaced with texture. The image processing profile is unchanged.

Compared with the existing CC0 [adult AP](https://commons.wikimedia.org/wiki/File:X-ray_of_normal_ankle_-_frontal.jpg)
and [15° internal-rotation](https://commons.wikimedia.org/wiki/File:X-ray_of_normal_ankle_-_15_degrees_internal_rotation.jpg)
references by Mikael Häggström, cortical and fine trabecular detail, as well
as the exact outline of the joint space, are not reproduced. The reference
crop and magnification differ. Do not claim clinical image equivalence.
Appearance is not itself an exposure measure ([ACR–AAPM–SIIM digital radiography guideline](https://pmc.ncbi.nlm.nih.gov/articles/PMC3553368/)).

The offline gate checks identical field, primary line integrals, primary
fluence and surface, preserved collimation, expected-signal contrast and the
effect of mAs on noise. The browser gate exposes all three views and compares
the actual detector pixels to the routed calculation in both phone and
desktop layouts. It explicitly guards lateral output from a frontal-only
change and checks the worked mortise route separately offline.
