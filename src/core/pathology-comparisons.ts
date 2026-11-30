// Each condition explains normal structure, mechanism and practical comparison.
export const PATHOLOGY_COMPARISONS:Record<string,readonly [string,string,string,string]>={
  "consolidation": [
    "Normally aerated alveoli transmit X-rays; vascular markings remain visible and the heart border is distinct.",
    "Inflammatory exudate displaces alveolar air, increasing attenuation. Air-filled bronchi can remain dark against the surrounding opacity.",
    "Look for air bronchograms and loss of the adjacent cardiac or diaphragmatic border. The silhouette sign localises contact with the affected lobe.",
    "chest-pa-erect"
  ],
  "pulmonary-oedema": [
    "The normal interstitium is thin and the peripheral lungs are relatively lucent.",
    "Fluid accumulates in the interstitium and/or alveoli, increasing attenuation. Distribution and cardiac findings depend on cause.",
    "Compare both lungs, hilar vessels and pleural spaces. Bilateral opacities alone do not establish cardiac failure.",
    "chest-pa-erect"
  ],
  "cardiomegaly": [
    "The cardiac silhouette occupies less than half the internal thoracic width on a suitable adult PA radiograph in many normal cases.",
    "An enlarged cardiac silhouette may reflect chamber enlargement or pericardial fluid. AP geometry also magnifies the anterior heart.",
    "Check projection, inspiration and rotation before comparing cardiac size; CT or echocardiography may answer different questions.",
    "chest-pa-erect"
  ],
  "atelectasis": [
    "Normally expanded lung maintains its volume and the fissures and hila occupy their expected positions.",
    "Loss of aeration reduces lung volume, bringing structures closer together and increasing opacity.",
    "Look for displaced fissures, elevated diaphragm or shift towards collapse, rather than relying on whiteness alone.",
    "chest-pa-erect"
  ],
  "tuberculosis": [
    "Normal apices have no focal cavity or airspace opacity, allowing for overlapping ribs and clavicles.",
    "Granulomatous inflammation and tissue necrosis can create opacities and cavities; appearances vary and may be normal.",
    "Compare apices, assess the entire image and escalate suspicion through local infection-control pathways.",
    "chest-pa-erect"
  ],
  "bullous-emphysema": [
    "Normal lung contains many alveoli separated by thin walls, supported by elastic tissue and a fine capillary network. On PA chest, pulmonary vessels taper towards the periphery and the diaphragms are usually domed.",
    "Emphysema destroys alveolar walls and reduces elastic recoil. Air trapping can increase lung volume and flatten diaphragms; coalescent airspaces may form bullae, conventionally greater than 1 cm, with very sparse internal vascular markings.",
    "Compare lung volume, diaphragm contour and vascular markings. Bullae are intrapulmonary; pleural air lies outside the visceral pleura. Do not assume a large lucency is pneumothorax. CT may clarify anatomy if indicated; COPD requires clinical assessment and post-bronchodilator spirometry.",
    "chest-pa-erect"
  ],
  "small-bowel-obstruction": [
    "Normal bowel calibre varies; gas may be present in both small and large bowel, and small bowel folds can cross the lumen.",
    "An obstruction prevents forward passage of fluid and gas. Proximal loops distend and distal bowel may decompress.",
    "Assess location and calibre of loops and fold pattern; CT can identify transition and complications. Normal plain films cannot exclude obstruction.",
    ""
  ],
  "pneumoperitoneum": [
    "Gas normally lies inside the bowel lumen, including the stomach, rather than freely between liver and diaphragm.",
    "A perforation or other cause allows gas into the peritoneal cavity. In an erect patient free gas may rise beneath a diaphragm.",
    "Distinguish subdiaphragmatic free air from interposed bowel. Negative radiography does not exclude perforation.",
    ""
  ],
  "sigmoid-volvulus": [
    "The sigmoid colon is mobile and normally not massively distended.",
    "Twisting of the sigmoid around its mesentery produces a closed-loop obstruction and can compromise blood supply.",
    "Identify disproportionate sigmoid distension and converging walls. Other obstruction patterns can mimic it; urgent escalation is important.",
    ""
  ],
  "clavicle-fracture": [
    "The clavicle forms a continuous curved strut between sternum and acromion.",
    "A fracture disrupts cortical continuity and may shorten or displace the fragments under muscular pull.",
    "Trace the entire clavicle and assess displacement, adjacent joints and any associated thoracic injury.",
    ""
  ],
  "distal-radius-fracture": [
    "The distal radius supports the carpus with a continuous cortex and normal articular inclination.",
    "A Colles-type pattern involves dorsal angulation or displacement of the distal fragment, usually after a fall on an outstretched hand.",
    "Compare PA and lateral alignment, radial length and articular extension; assess the distal radioulnar joint.",
    "wrist-lateral"
  ],
  "scaphoid-fracture": [
    "The scaphoid bridges proximal and distal carpal rows with a continuous cortex.",
    "A fracture may interrupt the cortex or trabeculae; the proximal fragment is vulnerable to impaired blood supply.",
    "Inspect the waist and poles on dedicated views. An initial negative X-ray does not rule out fracture; follow local suspected scaphoid pathways.",
    "wrist-pa"
  ],
  "shoulder-dislocation": [
    "The humeral head is centred on the glenoid with a congruent articulation.",
    "Anterior dislocation moves the humeral head out of the glenoid, often anteroinferiorly.",
    "Use orthogonal or adapted views to establish direction; assess associated fractures without forcing painful movement.",
    ""
  ],
  "bimalleolar-fracture": [
    "The medial and lateral malleoli form a congruent mortise around the talus.",
    "Fractures of both malleoli can disrupt the ankle ring and allow talar shift.",
    "Trace both cortices and inspect mortise symmetry, syndesmosis and talar alignment on appropriate views.",
    "ankle-ap"
  ],
  "knee-osteoarthritis": [
    "Articular cartilage is not directly visible on plain radiographs; its thickness is indirectly represented by joint spacing.",
    "Cartilage loss narrows joint space; altered loading can produce osteophytes and subchondral sclerosis.",
    "Compare compartments and weight-bearing status. Radiographic severity and pain do not necessarily correlate.",
    "knee-ap"
  ],
  "osteomyelitis": [
    "Normal bone has a continuous cortex and organised medullary trabeculae.",
    "Infection causes inflammation, oedema and potentially bone destruction or reactive new bone; plain radiographic changes may lag.",
    "Inspect cortical loss and periosteal reaction with clinical context. Early normal radiographs do not exclude infection.",
    ""
  ],
  "scoliosis": [
    "In a frontal standing spine examination the vertebral column is broadly aligned around the midline.",
    "Scoliosis involves coronal curvature and typically vertebral rotation, not simply lateral patient tilt.",
    "Evaluate alignment and rotation on appropriate standing full-length images; Cobb measurement requires defined end vertebrae.",
    ""
  ],
  "hip-fracture": [
    "The femoral neck connects the head to shaft with continuous cortical and trabecular lines.",
    "Fracture interrupts this continuity and may cause impaction, shortening or altered neck alignment.",
    "Trace the neck and Shenton line. Avoid forced rotation when fracture is suspected; occult fracture can require further imaging.",
    ""
  ],
  "vertebral-compression-fracture": [
    "Vertebral bodies generally maintain height with reasonably parallel endplates, allowing for normal regional shape variation.",
    "Compression can reduce anterior or overall vertebral height and disrupt endplate contour.",
    "Compare adjacent levels and prior images. Radiography alone may not determine age or cause of deformity.",
    "lspine-lateral"
  ],
  "rickets": [
    "A growing long bone has an organised growth plate and mineralised metaphyseal margin.",
    "Defective mineralisation of growing bone can cause metaphyseal widening, cupping and fraying.",
    "Assess age-appropriate growth plates and multiple sites. Adult comparison films are inappropriate for judging paediatric physes.",
    ""
  ],
  "jones-fracture": [
    "The fifth metatarsal base and proximal shaft have continuous cortex; normal ossification varies with age.",
    "A Jones fracture involves the proximal metaphyseal–diaphyseal junction of the fifth metatarsal, a region at risk of delayed union.",
    "Localise the fracture relative to the tuberosity and fourth–fifth intermetatarsal articulation; distinguish avulsion and stress injury.",
    "foot-dp"
  ],
  "pneumothorax": [
    "Normally the lung extends to the chest wall and vascular markings taper towards the periphery.",
    "Pleural air separates lung from chest wall and the lung recoils, leaving a visceral pleural boundary with absent lung markings beyond it.",
    "Trace the line and look beyond it. Bullae and skin folds may mimic it; clinical instability requires immediate escalation.",
    "chest-pa-erect"
  ],
  "pleural-effusion": [
    "The lateral costophrenic angles are usually sharp when included on an adequately inspired erect PA image.",
    "Fluid accumulates in the pleural space, displacing aerated lung and increasing basal attenuation; surface tension and gravity contribute to the meniscus.",
    "Compare both bases; supine fluid can layer posteriorly without a classic meniscus.",
    "chest-pa-erect"
  ],
  "intracranial-haemorrhage": [
    "Normal non-contrast CT shows grey–white differentiation, relatively low-attenuation CSF and symmetric spaces where appropriate.",
    "Acute clot commonly has higher attenuation than surrounding brain because of its cellular and protein content.",
    "Identify the compartment, mass effect and ventricular extension. Compare all slices and exclude mimics such as calcification.",
    ""
  ]
};
