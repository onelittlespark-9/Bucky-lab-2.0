# Position Fix tabletop parity

The lateral knee and wrist lessons reconstructed the selected mesh
without applying the same table and detector clearance as Radiography.
Learners could drag and rotate the limb into equipment in the lesson,
then see a different projection at that same setup in the room.

Both lesson frames now use the existing finite tabletop/detector solver
before reconstruction and before projecting the revealed landmarks.
It moves the entire posed mesh only along the detector normal; learner
controls, jaw setting, limb rotation and flexion remain untouched.
The standard start and worked images do not require a clearance shift.
Ankle positioning, scoring, and live Radiography behaviour are unchanged.

| Lateral rehearsal | Reachable settings | Minimum before | Minimum after | Changed primary paths (>0.01) |
| --- | --- | ---: | ---: | ---: |
| Knee rotation | +30° rotation, 75 mm caudal | −4.921 mm | +0.250 mm | 23,261 |
| Wrist centring | −32° rotation, 75 mm distal | −19.496 mm | +0.250 mm | 8,769 |

The numbers are model geometry and numerical clearance, not positioning
targets or clinical tolerances. The source test checks the same posed
mesh and primary rays against the room solver at the same settings.
It holds the aperture and exposure fixed and verifies that the affected
ray paths really change. The browser test confirms the same support
correction in Learning and Radiography on phone and desktop layouts,
while handing off to a fresh, closed-field exam.
