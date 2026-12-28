import type {ReviewImage} from './learning-radiograph';

export const REVIEW_STEPS = ['Patient identification','Labels and markers','Area of interest','Technique','Exposure','Collimation','Artefacts','Abnormalities','Need for repeat','Need for further projections'] as const;
type Answers = {prompt:string; options:readonly string[]; correct:number; why:string};
export type ReviewCase = {
  id:string; title:string; image:ReviewImage; comparison:ReviewImage; comparisonTitle:string;
  markers?:readonly ['L'|'R','L'|'R'];
  clinical?:'elbow-lateral'|'chest-pa-normal';
  criteria?:{label:string;href:string};
  comparisonCue?:string; referral:string; record:string; visualDescription:string;
  questions:readonly Answers[];
};
export const WORKED_REVIEW:ReviewCase={
  id:'worked-elbow',title:'Left lateral elbow',image:'elbow-clipped',comparison:'elbow-lateral',comparisonTitle:'Same lateral elbow, wider field',clinical:'elbow-lateral',
  referral:'Adult after a fall, with focal left elbow tenderness. The AP image is available and adequate. Review the lateral before ending the examination.',
  record:'Scenario record: identity and left side verified; a correct physical marker was recorded, but is not rendered in this simulator. No motion or external object was recorded. No clinical exposure index is supplied.',
  visualDescription:'The distal humerus and part of the joint are visible, but a straight field edge crosses the joint region and proximal forearm.',
  questions:[{prompt:'What is the main problem, and what would you do?',options:['Accept the lateral because the AP is adequate.','Review the field, then correct positioning or collimation and repeat the lateral if still needed.','Increase mAs to recover the missing anatomy.'],correct:1,why:'The field edge cuts through required anatomy. The AP does not replace the lateral, and increasing exposure cannot recover anatomy outside the beam.'}],
};
export const REVIEW_BANK:readonly ReviewCase[]=[
  {id:'chest-bases',title:'PA erect chest',image:'chest-clipped',comparison:'chest-pa',comparisonTitle:'Same PA chest, extended inferior field',clinical:'chest-pa-normal',
    referral:'The referral asks whether there is pleural fluid. Review this erect PA chest before deciding whether it is sufficient.',
    record:'Scenario record: identity and projection verified. No prior image is available. Any R/L display labels are orientation indicators, not physical markers. No clinical exposure index is supplied.',
    visualDescription:'A horizontal field boundary crosses the lower chest. The lateral lower margins of the lungs do not reach their expected recesses in the displayed field.',
    questions:[
      {prompt:'Which feature most limits the answer to the referral?',options:['The lower field does not include the costophrenic angles.','No lateral projection has been acquired.','The image is too bright to judge cardiac size.'],correct:0,why:'The bases and lateral costophrenic angles matter when the referral asks about pleural fluid. A field edge is direct evidence of incomplete coverage.'},
      {prompt:'What is the best next step if checking the acquisition confirms the bases were not imaged?',options:['Use display zoom to restore the missing bases.','Perform a lateral instead of correcting the PA.','Correct centring and the inferior field, then repeat the PA if justified.'],correct:2,why:'If masking alone is responsible, inspect the original acquisition first. If the bases were outside the beam, processing cannot recover them. Correct geometry before any justified repeat.'}]},
  {id:'elbow-second-view',title:'AP left elbow',image:'elbow-ap',comparison:'elbow-lateral',comparisonTitle:'Companion lateral elbow projection',clinical:'elbow-lateral',
    referral:'Adult with left elbow pain after trauma. The local examination protocol calls for AP and lateral views. Only the AP has been acquired so far.',
    record:'Scenario record: patient, laterality and marker verified; no motion reported. No clinical exposure index is supplied. The patient can tolerate an adapted lateral if needed.',
    visualDescription:'An AP view shows the distal humerus beside the proximal radius and ulna. It does not show the elbow in profile.',
    questions:[
      {prompt:'Which PLATECAANN decision applies next?',options:['Repeat the AP to produce an orthogonal view.','Consider the need for a further projection: obtain the lateral under local protocol.','Accept the examination because one view is sufficient.'],correct:1,why:'A technically adequate AP does not answer every question. A complementary lateral provides another plane and may show displacement or fat-pad findings not clear on AP.'},
      {prompt:'What should you look for on the lateral to assess rotation?',options:['Check the humeral condyles are substantially superimposed.','Check that the forearm bones are completely separated along their length.','Check that the exposure index matches that for the AP exactly.'],correct:0,why:'Near-superimposition of the humeral condyles supports a true lateral. Position and tolerance are considered together; exposure index cannot establish rotation.'}]},
  {id:'chest-adequacy',title:'PA chest with mild rotation',image:'chest-slight-rotation',comparison:'chest-pa',comparisonTitle:'Same PA chest, neutral rotation',clinical:'chest-pa-normal',
    referral:'Adult chest examination. Observe the whole field before deciding whether a mild positioning discrepancy merits a second exposure.',
    record:'Scenario record: identity and markers verified. Mild rotation was noted; the required structures remain assessable and no motion was recorded.',
    visualDescription:'Both lung apices and lateral costophrenic recesses are within the field. There is slight asymmetry between the medial clavicles and the midline.',
    questions:[
      {prompt:'How would you judge whether rotation warrants a repeat?',options:['Repeat whenever the medial clavicles are not perfectly symmetrical.','Increase exposure before deciding if positioning is adequate.','Weigh the effect on the clinical question; accept if adequate and note limitations where appropriate.'],correct:2,why:'A minor positioning imperfection alone is not a reason to repeat. Consider what information a new exposure would add and follow local procedure.'},
      {prompt:'What helps you recognise rotation on a frontal chest image?',options:['Compare the medial clavicles to the thoracic spinous processes.','Use only the apparent brightness of the lung fields.','Count the visual markers rather than anatomical landmarks.'],correct:0,why:'The relation of the medial clavicles to the spinous processes is a useful rotation check; take patient asymmetry and projection into account.'}]},
  {id:'abdomen-field',title:'Supine AP abdomen',image:'abdomen-lateral-cutoff',comparison:'abdomen-wide-field',comparisonTitle:'Same abdomen, lateral field restored',
    referral:'An adult is being investigated for possible bowel obstruction. Review the coverage of this AP image before deciding whether it can answer the referral.',
    record:'Scenario record: identification is verified; the displayed image has no additional electronic masking. The simulator does not reproduce a physical side marker or a clinical exposure index.',
    visualDescription:'A straight vertical edge on one side cuts through soft tissue and the outer iliac wing. The abdominal flank on that side does not reach its visible outer margin.',
    comparisonCue:'Follow the straight vertical edge on the original and the soft-tissue strip and outer iliac wing restored beside it in the second image. The anatomy, positioning, detector and exposure factors are the same; only one beam edge opens. The wider image demonstrates that correction, not proof that every boundary of the abdomen is covered.',
    criteria:{label:'Royal College of Radiologists: abdominal radiograph coverage',href:'https://www.rcr.ac.uk/career-development/audit-quality-improvement/auditlive-radiology-templates/the-image-quality-of-abdominal-radiography-qsi-ref-xr-503/'},
    questions:[
      {prompt:'What is the main coverage problem visible here?',options:['A lateral field edge cuts across the abdominal flank.','Motion has blurred both abdominal walls.','The central abdominal anatomy is missing because kVp is too low.'],correct:0,why:'The straight edge stops within the anatomy. Inspect both flanks, as well as the required superior and inferior limits; central structures alone do not establish adequate coverage.'},
      {prompt:'The acquisition confirms the missing flank was not irradiated. What should you consider next?',options:['Raise mAs and leave the field as it is.','Review the referral, correct centring or field coverage, then repeat only if the missing area matters.','Always open every jaw fully and repeat.'],correct:1,why:'Display changes and more exposure cannot recover unirradiated tissue. Use the smallest field that covers the anatomy required for the clinical question, and justify any repeat under local procedure.'},
    ]},
  {id:'chest-lower-field',title:'PA chest: extra field below the lungs',image:'chest-lower-full',comparison:'chest-lower-tight',comparisonTitle:'Same PA chest, lower beam edge raised',
    referral:'Review this PA chest. The quality review notes a wide strip of upper abdomen below the lungs. Decide what a field adjustment can and cannot change.',
    record:'Scenario record: patient and projection verified; no electronic masking applied. The model has one fixed breathing state. This exercise asks about image acquisition, not whether to repeat this patient’s exposure.',
    visualDescription:'Both lungs fit in the field, including their upper tips and lower outer margins. A broad, pale band of upper abdominal tissue is included below the lowest lung margins.',
    comparisonCue:'Compare the original amber strip with the new lower beam edge. The upper edge, anatomy, position and selected exposure factors are unchanged. This model captures roughly 9.4 cm below the lowest projected lung point before the adjustment and 0.7 cm after it. Both projected lungs stay in the field; the diaphragm does not move.',
    criteria:{label:'Cambridge clinical comparison: inspiration and expiration in the same patient (figures 1.2 and 1.3)',href:'https://assets.cambridge.org/97805217/35636/excerpt/9780521735636_excerpt.pdf#page=3'},
    questions:[
      {prompt:'For the next acquisition, what could reduce the extra field while preserving both lung tips?',options:['Raise only the lower beam edge while keeping both lung bases in the field.','Move both field edges down by the same amount.','Increase kVp to hide the tissue below the lungs.'],correct:0,why:'The field edge controls which tissue is irradiated. Bringing up only the lower edge can reduce the extra lower field without moving the upper edge.'},
      {prompt:'Does the narrower field show that the patient took a deeper breath?',options:['Yes. Less upper abdomen always means deeper inspiration.','No. The same anatomy was exposed. Compare diaphragm level and lung appearance separately when judging inspiration.','Yes, because moving a collimator also moves the diaphragm.'],correct:1,why:'Collimation changes the exposed area, not the lung volume. In this model the diaphragm is fixed. The clinical reference shows two actual respiratory states, not two different fields.'}]},
  {id:'forearm-recentre',title:'AP forearm with an incomplete elbow',image:'forearm-off-receptor',comparison:'forearm-recentred',comparisonTitle:'Same AP forearm, repositioned on the receptor',
    referral:'An adult has forearm pain after a fall. Review whether this AP image includes both joints before ending the examination.',
    record:'Scenario record: the light field covered the whole detector and no electronic crop was applied. Patient and side were checked; no clinical exposure index is supplied.',
    visualDescription:'The wrist and shafts are visible, but the elbow reaches the very top of the detector image and the distal humerus is incomplete.',
    comparisonCue:'The image on the right moves the same forearm down relative to the receptor. Follow the elbow and wrist together. The beam, detector and exposure factors stay fixed; an entirely open field cannot recover anatomy beyond the receptor.',
    questions:[
      {prompt:'What is the main reason the elbow is incomplete?',options:['The elbow runs beyond the detector.','The wrist has moved into the elbow’s image.','A collimator jaw has covered the elbow.'],correct:0,why:'The setup record rules out a closed jaw and a display crop. A joint beyond the active detector cannot appear in the image, regardless of how wide the field is.'},
      {prompt:'What would you change before considering a repeat?',options:['Increase the mAs and leave the forearm in place.','Reposition the forearm or receptor so both joints fit, then check centring and collimate to the required anatomy.','Open the collimators farther without moving the forearm or receptor.'],correct:1,why:'Correct the anatomy-to-receptor geometry first. Verify that both joints fit before restricting the field and deciding whether a repeat is justified.'},
    ]},
  {id:'chest-noise',title:'PA chest: exposure and image noise',image:'chest-low-mas',comparison:'chest-pa',comparisonTitle:'Ref. mAs',
    referral:'Review a PA chest image for fine detail. Decide whether the appearance alone tells you how much exposure reached the detector.',
    record:'Scenario record: positioning and collimation were unchanged between simulator runs. No motion or clinical exposure index is provided.',
    visualDescription:'Fine, irregular grain is visible over the included anatomy, especially in denser regions. The field edges are unchanged; there is no directional smearing.',
    comparisonCue:'Compare the same area in both images, such as the tissue beside the spine. In the original run, mAs was one quarter of the comparison setting; kVp, detector, field, distance and patient pose were held fixed. The difference is simulated acquisition noise, not a brightness setting. Neither setting is a clinical recommendation.',
    criteria:{label:'AAPM guidance: detector exposure, noise and display brightness',href:'https://www.aapm.org/pubs/reports/detail.asp?docid=111'},
    questions:[
      {prompt:'What should you inspect before deciding whether exposure has limited this image?',options:['Overall brightness alone.','Fine detail and grain in the required anatomy, alongside the acquisition record.','The visible width of the collimation border alone.'],correct:1,why:'Processing can change brightness without improving signal-to-noise. Inspect the structures needed for the referral, and use detector exposure feedback if available.'},
      {prompt:'Would changing the display brightness recover fine detail obscured by acquisition noise?',options:['Yes, raising brightness increases detector exposure after the fact.','Yes, if both lung apices are included.','No. Review whether essential detail is assessable before considering a repeat.'],correct:2,why:'Display changes do not add detected photons. An exposure indicator is separate from image brightness and is not a patient dose measurement or a repeat trigger on its own.'},
    ]},
  {id:'hip-laterality',title:'AP hip: check the side',image:'hip-ap-marker',comparison:'hip-ap-marker',comparisonTitle:'Worked example: verified left side',markers:['R','L'],
    referral:'Fictional referral: AP left hip. Review the acquired image before it is released.',
    record:'Scenario record: patient identity and AP projection match. The letter shown represents an acquisition-side marker for this exercise. No independent confirmation of the exposed side is available yet.',
    visualDescription:'The image shows an AP hip. The acquisition-side marker displayed on the image reads R.',
    comparisonCue:'These examples use the same reconstructed detector image, with different teaching overlays. The L example assumes independent verification of the left side. It does not show how to fix the original by editing its marker.',
    criteria:{label:'Society of Radiographers: use of anatomical side markers',href:'https://www.sor.org/learning-advice/professional-body-guidance-and-publications/documents-and-publications/policy-guidance-document-library/use-of-anatomical-side-markers'},
    questions:[
      {prompt:'What does the evidence establish about laterality?',options:['The referral proves the exposed hip is left.','The R marker proves that the right hip was exposed.','The referral and marker disagree; the actual exposed side is not confirmed.'],correct:2,why:'A mismatch alone cannot tell you whether the wrong side was exposed or the wrong marker was used. Screen position or display orientation does not resolve it.'},
      {prompt:'What is the best next step before releasing this image?',options:['Change R to L so the image agrees with the referral.','Hold the image and check the exposed side through the local verification and escalation process.','Accept the image because the patient and projection match.'],correct:1,why:'Do not release or guess a replacement label while laterality is unresolved. Follow local procedure. This exercise does not determine whether another exposure is needed.'},
    ]},

];
export const WORKED_STEPS = [
  'Check the identity against the referral and acquisition record. It cannot be verified from the anatomy.',
  'Confirm left and lateral. The fictional record verifies the physical marker; the simulator does not render it.',
  'Look for the joint, distal humerus and proximal radius and ulna. The field edge cuts through the region you need to evaluate.',
  'Use the projected relationship of the distal humerus and forearm and compare with the published lateral. Position alone cannot compensate for incomplete coverage.',
  'Inspect detail and noise in included anatomy. Display brightness alone does not establish detector exposure.',
  'The straight edge stops within the region of interest. Compare the same geometry with broader collimation and keep the field limited to what is needed.',
  'Check for motion, clothing and other superimposed material. The sharp field boundary here is not motion.',
  'Inspect included bone and soft tissues systematically. An incomplete simulation cannot exclude injury in the omitted region.',
  'If inspection confirms the region was not acquired, the incomplete lateral may warrant a corrected repeat under local procedure.',
  'The adequate AP is already present in this scenario. Do not add a third view just to compensate for an inadequate lateral.',
] as const;
