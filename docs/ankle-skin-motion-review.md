# Ankle flexion: identify where the skin loses contact with its source anatomy

**Offline research only.** No new control, model, exposure or release. Tests start from the exact existing ankle pack and its derived shared skin, not an independent CT volume.

At 32 sampled slider settings, the script checks 26,617 unique posed bone vertices with two orthogonal parity rays. Neutral and the sampled settings between −14° and +20° contain every sampled vertex; −15° and +21° are the first failing tested integer settings on their respective sides. These are simulator controls, **not** qualified ranges or clinical angles. At −35° and +60° respectively, 72 and 90 source points of the fibula are outside the skin in both passes. No other baseline bone layers fail this screen. The two rays agree on every baseline point. Point counts are not penetration depth or surface area; the screen does not prove all intervening angles, every bone face or absence of global surface intersections.

The determinant of the local skin transform remains positive on all 35,484 unique skin vertices tested (at +60° the minimum is approximately 0.313). A finite difference independently confirms the analytic value at the minimum witness per pose. So the observed fibula escape does not require a local fold in the sampled skin: the bone is stationary while the nearby envelope receives part of the foot rotation.

Three offline trials shifted the same skin **and** soft-tissue blend 8, 16 or 24 mm towards the foot, retaining exact source bones and neutral skin. They reduced fibula failures at +60° from 90 to 63, 51 or 43, but added 99, 268 or 457 calcaneus failures; the largest shift also adds 33 talus failures. None is acceptable. A next candidate needs local support from the distal fibula **and** calcaneus/talus, with smooth transitions and bone contact checks; no wider cosmetic blend or clinical positioning claim follows from these findings.

Run `node --import tsx scripts/review-ankle-skin-motion.ts` on the prepared assets. The file pins the existing ankle binary and registration metadata hashes. It changes neither the build pipeline nor the application.
