# RadRegistry-credited anatomy source parity

Official credits: https://www.radregistryprep.com/credits

DVC (lucgrn3/anatomy-models) is already used by the limb renderer. The public
repository provides bones, muscles, ligaments, index and per-node attribution.
It does not publish the fitted MakeHuman skin or fitted organ files in that
repository. Do not describe the source repository as the complete RadRegistry
patient or imply access to its proprietary application.

This branch acquires the same upstream MakeHuman base mesh and default rig
(CC0 data) and BodyParts3D organ geometry (CC BY-SA 2.1 Japan) from a pinned
full-resolution 4.3 mirror, with Git and LFS hashes verified. RadRegistry's
specific BodyParts3D release is not disclosed. Original coordinates are
retained and a single fit to homologous rib landmarks is evaluated on held-out
landmarks. Registered output is review-only and not a clinical acceptance.
All source attributions and applicable share-alike terms must travel with
any redistributed geometry. The original source code licences are separate.

Next acceptance gates: fit MakeHuman skin and joint weights to the existing
skeleton, check physical containment and overlap of each organ, generate
paired PA/AP/lateral room and X-ray projections from the same pose, assess
against independently licensed clinical images (including Haggstrom CC0),
and only then select a new default. Do not reintroduce the retired CT viewer
or an unchanged CT volume as a radiograph fallback.
