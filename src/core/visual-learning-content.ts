export type ConceptKind='msp'|'planes'|'elbow'|'attenuation'|'noise'|'distance'|'field';
export type Concept=readonly [string,string,string,string,ConceptKind];
export const CONCEPTS:Record<string,Concept[]>={
  "positioning": [
    [
      "Median sagittal plane (MSP)",
      "The vertical plane that divides the body into equal right and left halves. It runs through the nose, sternum and pubic symphysis; it is a plane, not a skin line.",
      "For a frontal chest the MSP is perpendicular to the receptor; a lateral chest places it parallel. Rotation changes projected distances between clavicles and spine even when the beam is centred.",
      "A rotated chest may simulate mediastinal widening. Compare medial clavicular heads with the thoracic spinous processes.",
      "msp"
    ],
    [
      "Coronal and transverse planes",
      "Coronal planes separate anterior and posterior; transverse planes separate superior and inferior. The mid-coronal plane divides the body into front and back portions.",
      "Use these planes to describe patient orientation and tube alignment independently of posture.",
      "An AP supine abdomen and erect AP chest both have an anterior-to-posterior beam; the posture is different.",
      "planes"
    ],
    [
      "Projection and rotation",
      "AP and PA name the direction of travel through the patient. Lateral and oblique projections separate or superimpose anatomy in different ways.",
      "Keeping the object close to the receptor reduces magnification; rotating it can open a joint space or superimpose condyles.",
      "A true lateral elbow typically superimposes humeral epicondyles and uses approximately 90° flexion; do not force a traumatised elbow.",
      "elbow"
    ]
  ],
  "anatomy": [
    [
      "Read anatomy as a projection",
      "A radiograph is a sum of attenuation along each ray, not an anatomical slice. Dense structures can overlap a joint or lung.",
      "Trace each cortex, then joint alignment and soft tissues. Compare orthogonal views where clinically indicated.",
      "The radial head overlaps part of the ulna in some views. A separate projection may reveal a cortical break that was obscured.",
      "elbow"
    ],
    [
      "Spatial terminology",
      "Medial means towards the MSP; lateral means away. Proximal and distal refer to distance along a limb from its attachment.",
      "Describe side, site and relation consistently; a viewer’s left is not necessarily the patient’s left.",
      "In standard frontal display the patient’s right is generally on the viewer’s left. Confirm the physical side marker.",
      "planes"
    ]
  ],
  "physics": [
    [
      "Why tissues look different",
      "Photons are attenuated by absorption and scatter. Air attenuates little, soft tissue more, and mineralised bone generally more still at diagnostic energies.",
      "The detector records transmitted photons; digital processing maps the signal to grayscale. More thickness generally increases attenuation.",
      "Two bones overlap and create a denser projected region even if neither is diseased.",
      "attenuation"
    ],
    [
      "Beam spectrum versus photon quantity",
      "kVp controls maximum photon energy and changes the spectrum; mAs primarily controls the number of photons produced at otherwise fixed settings.",
      "Higher kVp generally improves penetration and changes subject contrast. Higher mAs reduces relative quantum noise but increases output.",
      "At fixed kVp and geometry, quadrupling mAs approximately doubles quantum-limited signal-to-noise ratio, not image brightness.",
      "noise"
    ]
  ],
  "exposure": [
    [
      "Distance and receptor exposure",
      "SID is focal spot to detector. At fixed output, fluence in free air follows an inverse-square relationship.",
      "Changing 100 cm to 200 cm reduces incident fluence to one quarter; maintaining comparable free-air receptor fluence would require approximately four times the mAs.",
      "This is a simplified calculation; patient attenuation, grid and AEC also influence actual technique.",
      "distance"
    ],
    [
      "Noise and dose",
      "At low photon counts random variations obscure subtle anatomy. Digital processing can conceal excessive exposure.",
      "Use exposure indicators and diagnostic quality rather than displayed brightness; follow equipment-specific protocols and local DRLs.",
      "Compare the genuine chest image with the digitally added noise example below. A smoother image alone does not justify extra dose.",
      "noise"
    ]
  ],
  "room": [
    [
      "Align the focal spot, patient and receptor",
      "The focal spot is the origin of a divergent beam. The central ray intersects the receptor at the chosen centring point.",
      "Collimator blades restrict the field; the light field is a positioning aid that must be congruent with the radiation field within equipment tolerances.",
      "A misaligned tube can cut off anatomy or cause grid cut-off. Reposition the tube and receptor before exposing.",
      "distance"
    ],
    [
      "Grid and scatter",
      "A grid between patient and receptor preferentially absorbs oblique scatter but also removes some primary photons.",
      "It can improve contrast for thicker anatomy, with an exposure penalty; use the appropriate grid and alignment.",
      "A centred grid can improve abdominal contrast. An off-centred focused grid may produce non-uniform signal.",
      "attenuation"
    ]
  ],
  "reporting": [
    [
      "Rotation or genuine asymmetry?",
      "Rotation alters superimposition and apparent widths. First evaluate projection, side markers, inclusion, inspiration and artefacts.",
      "On frontal chest, compare clavicular heads and spinous processes; distinguish acquisition error from pathology.",
      "Mild rotation alone does not automatically require repeat exposure if the clinical question is answered.",
      "msp"
    ],
    [
      "Missing anatomy cannot be recovered",
      "Collimation determines which anatomy receives useful radiation. Electronic cropping only removes displayed pixels.",
      "Use PLATECAANN to assess clinical adequacy and document limitations. Repeat only where justified by diagnostic benefit.",
      "A missing costophrenic angle may conceal an effusion; windowing cannot reconstruct anatomy outside the irradiated field.",
      "field"
    ]
  ],
  "reference": [
    [
      "Why projection criteria matter",
      "A positioning instruction is chosen to demonstrate an anatomical relationship, not just to reproduce a pose.",
      "Use the selected examination’s centring, required anatomy and rotation checks below; compare with its clinical reference when available.",
      "A lateral view separates depth relationships that overlap on frontal views. Assess whether the intended relationship is achieved.",
      "elbow"
    ]
  ],
  "curriculum": [
    [
      "From clinical question to image",
      "The same projection may be adapted to a patient’s pain, mobility and clinical question. Confirm identity, site and justification before exposure.",
      "A supported AP chest may be safer than erect PA in a patient unable to stand; document projection and limitations.",
      "Apparent heart enlargement on AP may be geometric. Compare projection and distance before attributing disease.",
      "distance"
    ]
  ],
  "physics-course": [
    [
      "Build a physical model before memorising settings",
      "Follow energy from an accelerated electron to photon production, interaction with tissue, receptor signal and image display.",
      "The diagrams in this course distinguish energy, quantity and geometry. CT reconstructs attenuation from many views; MRI, ultrasound and nuclear medicine use distinct signal mechanisms.",
      "A CT number represents relative attenuation at the acquisition spectrum; ultrasound echogenicity represents returning acoustic signal, not X-ray density.",
      "attenuation"
    ]
  ],
  "clinical-referral": [
    [
      "AP versus PA: a geometric effect",
      "The direction of the beam determines which structures are near the detector. On AP chest, the anterior heart may lie farther from the receptor.",
      "A magnified silhouette can imitate cardiomegaly. Check positioning and projection before interpreting serial studies.",
      "For a patient unable to stand, adapt safely and document the limitation. Do not repeat solely to obtain a textbook PA.",
      "distance"
    ]
  ],
  "clinical-review": [
    [
      "Evaluate coverage before interpreting pathology",
      "The irradiated field defines the available anatomy. Electronic cropping cannot restore missing structures.",
      "PLATECAANN is a structured prompt, not a requirement to repeat every imperfect exposure.",
      "If a costophrenic angle is excluded in suspected effusion, the clinical question may remain unanswered; evaluate benefit and dose before repeating.",
      "field"
    ]
  ],
  "clinical-manual": [
    [
      "Exposure settings and image appearance",
      "mAs controls photon quantity at fixed kVp and geometry. kVp changes the spectrum and attenuation.",
      "Use exposure indicators and quantum noise, not brightness alone. Review acquisition geometry before changing technique.",
      "Increasing mAs may reduce noise but cannot correct rotation or an excluded anatomical structure.",
      "noise"
    ]
  ],
  "clinical-protection": [
    [
      "Reduce unnecessary exposure",
      "Collimation reduces the irradiated volume and generally reduces scatter. Distance and protective barriers reduce occupational exposure.",
      "Under UK IR(ME)R, exposures must be justified and optimised within applicable roles and employer procedures; DRLs are investigation levels, not individual dose limits.",
      "A repeat for a clipped region requires a clinical benefit; do not expose an unrelated region simply to make a symmetrical image.",
      "field"
    ]
  ]
};
