# Upright-Bucky Garth shoulder positioning

Open **Radiography → Adapted views → Garth shoulder · Apical oblique**,
or open **Shoulder** and choose it below the standard AP exam. Search for
“Garth”, “apical oblique” or “seated shoulder”.

The simulation distinguishes a standing patient from a patient on a backless
chair. It models this as the same **upright-Bucky Garth** geometry with a
different patient height. The examined shoulder is next to the Bucky in
posterior obliquity; the detector stays vertical while the central ray angles
down towards the glenohumeral joint. The demonstration sets both angles to
45° as described in [the apical oblique study](https://pubmed.ncbi.nlm.nih.gov/3495969/)
and Clark’s *Positioning in Radiography*, 13th ed., ch. 3, figs. 3.8–3.9.

- Changing posture or moving the patient does not automatically move the
  source or receptor. Adjust patient obliquity and location, tube height
  and caudal angle, and Bucky height and lateral location independently.
- Use the overhead view to check which shoulder is nearer the Bucky.
  Use the side and Bucky-face views to distinguish a beam that misses the
  glenohumeral centre from one that reaches the joint but misses the
  detector centre. Follow the measured centre-ray intersection, not a
  rotated 2D field overlay.
- “Geometry aligned” applies only to the interactive schematic. There is
  no clinical score, radiograph, collimator footprint or practice credit.
  The shoulder outline and joint centres are schematic in this exercise,
  not measured patient-specific landmarks.

This is **not a true axial projection**. The separately described local
[Norfolk and Norwich seated modified axial protocol, Appendix 9](https://www.nnuh.nhs.uk/publication/download/justification-criteria-technique-guide-for-plain-radiological-examinations-version-8/#page=53)
places its cassette behind the patient with elbow contact and uses a
compound beam angle, not the illustrated vertical Bucky. Neither that
setup, a Wallace variant, nor a true axial view is implemented here.

The next gate is to use actual pose-linked bilateral scapula, clavicle,
humerus and soft tissues in room and detector geometry, validate patient
support and source/detector coverage, and check representative images
against a permitted reference. The standard AP shoulder is unchanged.

## Adjustable backless chair

In **Seated on backless chair → Patient**, the chair height moves the
seated figure and both joint centres together. The detector and tube
do not move until you adjust them. The 380–540 mm slider range and the
fixed shoulder-to-seat distance describe this schematic, not a clinical
prescription or an implied patient size. Standing geometry ignores the
chair setting. **Show aligned geometry** retains the selected chair
height and moves the equipment back to the worked setup.

For example, raise the seat from 455 to 520 mm in the aligned schematic.
The shoulder rises 65 mm, the beam misses it by 46.0 mm, and the ray
still reaches the detector centre. This lets a learner see why aligning
the beam to the Bucky does not guarantee centring at the joint. Realign
without lowering the chair; both values return to zero, with tube and
Bucky raised 65 mm. The standard AP shoulder, true axial status and the
positioning-only boundary are unchanged.
