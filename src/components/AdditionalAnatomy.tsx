import {useState} from 'react';
import {dartmouthReferencePage} from '../core/projection-reading';

// Regions and additional views outside the simulator examination catalogue.
const studies = [
 {region:'Skull', views:'PA, lateral and Towne', page:38},
 {region:'Orbits', views:'Occipitofrontal and occipitomental', page:25},
 {region:'Nasal bones', views:'Lateral and occipitomental', page:24},
 {region:'Paranasal sinuses', views:'Occipitofrontal, occipitomental and lateral', page:32},
 {region:'Zygomatic arches', views:'Submentovertical and occipitomental', page:45},
 {region:'Mandible', views:'PA and lateral oblique', page:23},
 {region:'Temporomandibular joints', views:'Axial transcranial views', page:39},
 {region:'Clavicle', views:'AP and AP axial', page:10},
 {region:'Acromioclavicular joints', views:'Bilateral frontal views', page:3},
 {region:'Sternoclavicular joints', views:'Oblique views', page:36},
 {region:'Scapula', views:'AP and lateral', page:33},
 {region:'Sternum', views:'Oblique and lateral', page:37},
 {region:'Ribs', views:'Frontal and oblique', page:29},
 {region:'Fingers and thumb', views:'Oblique and lateral digit views', page:13},
 {region:'Hand', views:'Lateral hand', page:17},
 {region:'Sacroiliac joints', views:'Frontal and oblique', page:30},
 {region:'Sacrum and coccyx', views:'AP and lateral', page:31},
 {region:'Calcaneum', views:'Axial and lateral', page:27},
 {region:'Toes', views:'Oblique and lateral digit views', page:42},
];

export function AdditionalAnatomy() {
 const [region,setRegion]=useState(studies[0].region);
 const study=studies.find(item=>item.region===region)!;
 return <details className="learning-detail">
  <summary>Additional anatomy and views for study</summary>
  <p>Explore anatomy beyond the current simulation catalogue. These illustrated examples come from a US teaching department. Use local UK protocols for clinical examinations.</p>
  <label>Study region <select aria-label="Study region" value={region} onChange={e=>setRegion(e.target.value)}>
   {studies.map(item=><option key={item.region}>{item.region}</option>)}
  </select></label>
  <p>{study.views}</p>
  <a href={dartmouthReferencePage(study.page)} target="_blank" rel="noopener noreferrer">View {study.region.toLowerCase()} in the illustrated guide (PDF page {study.page})</a>
 </details>;
}
