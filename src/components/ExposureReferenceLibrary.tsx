import {useState} from 'react';
import {EXPOSURE_REFERENCE_LIBRARY, exposureReference} from '../core/exposure-reference-library';
import {LEARNING_VISUALS} from '../core/learning-visuals';
import {projectionReading} from '../core/projection-reading';
import reviewed from '../core/real-radiograph-manifest.json';
import './ExposureReferenceLibrary.css';
import {projectionExposure} from '../core/projection-exposures';
import {ProjectionExposureDetails} from './ProjectionExposureGuide';

interface RealImage{src?:string;note:string;author:string;licence:string;sourceUrl:string;markers:{x:number;y:number;label:string}[]}
const chest = LEARNING_VISUALS.anatomy.find(item => item.src === '/clinical-reference/chest-pa-normal.jpg');
const radiographs: Record<string, RealImage> = {...reviewed};
if (chest?.source) {
 radiographs['chest-pa-erect'] = {src: chest.src, note: chest.caption, author: chest.source.author,
  licence: chest.source.licence, sourceUrl: chest.source.url, markers: chest.markers ?? []};
}

function ReferenceIllustration({src,alt,caption}: {src:string;alt:string;caption:string}){
 const[error,setError]=useState(false);
 return <figure className="reference-illustration">{error?<p role="alert">This schematic could not be loaded. Consult the written guidance.</p>:<img src={src} alt={alt} loading="eager" decoding="async" onError={()=>setError(true)}/>}
  <figcaption>{caption}</figcaption></figure>;
}
function ClinicalRadiograph({examId,title,record}: {examId:string;title:string;record:RealImage}){
 const[error,setError]=useState(false);
 const [showLabels,setShowLabels]=useState(true);
 const [selected,setSelected]=useState<string | null>(null);
 const [zoom,setZoom]=useState(100);
 const [invert,setInvert]=useState(false);
 const [contrast,setContrast]=useState(100);
 return <figure className="reference-real-figure">
  <p className="reference-image-kind">Real radiograph · {title}</p>
  {error?<p role="alert">The verified clinical radiograph could not be loaded. Refer to written projection guidance.</p>:<>
   <div className="reference-viewer-toolbar" role="group" aria-label="Radiograph viewer controls">
    <label>Zoom <input aria-label="Radiograph zoom" type="range" min={100} max={250} step={25} value={zoom} onChange={e=>setZoom(Number(e.target.value))}/>{zoom}%</label>
    <label>Contrast <input aria-label="Radiograph contrast" type="range" min={50} max={200} value={contrast} onChange={e=>setContrast(Number(e.target.value))}/></label>
    <button type="button" aria-pressed={invert} onClick={()=>setInvert(v=>!v)}>Invert</button>
    <button type="button" onClick={()=>{setZoom(100);setContrast(100);setInvert(false);setSelected(null);setShowLabels(true)}}>Reset viewer</button>
   </div><div className="reference-viewer-viewport"><div className="reference-real-image-wrap" style={{width:`${zoom}%`,maxWidth:"none"}}>
    <img key={examId} className="reference-real-image" style={{filter:`contrast(${contrast}%) invert(${invert?100:0}%)`}} data-clinical-reference={examId} src={record.src ?? `/clinical-reference/${examId}.jpg`} alt={`Clinical radiograph of ${title.toLowerCase()}, as acquired. ${record.note}`} loading="eager" decoding="async" onError={()=>setError(true)}/>
    {showLabels && record.markers.map((m,i)=>(!selected || selected === m.label) && <button type="button" key={m.label} className="reference-anatomy-pin" style={{left:`${m.x}%`,top:`${m.y}%`}} title={m.label} aria-label={`Highlight structure ${i+1}: ${m.label}`} aria-pressed={selected===m.label} onClick={()=>setSelected(selected===m.label?null:m.label)}>{i+1}</button>)}
   </div></div></>}
  <figcaption>
   <strong>Expected radiographic anatomy — not a photograph of patient positioning.</strong>
   <p>{record.note}</p><p>Display adjustments are for learning only and do not alter the source image. Anatomical pointers, where available, are illustrative and require clinical review.</p>
   {record.markers.length>0&&<><button className="reference-toggle-labels" type="button" aria-pressed={showLabels} onClick={()=>{setSelected(null);setShowLabels(v=>!v)}}>{showLabels?'Hide':'Show'} anatomical labels</button>
   <ol className="reference-anatomy-key">{record.markers.map(m=><li key={m.label}><button type="button" aria-pressed={showLabels && selected===m.label} onClick={()=>{setSelected(selected===m.label?null:m.label);setShowLabels(true)}}>{m.label}</button></li>)}</ol></>}
   <p>Image by {record.author}. <a href={record.sourceUrl} target="_blank" rel="noopener noreferrer">Original and attribution</a> · {record.licence.startsWith('CC BY') ? <a href={'https://creativecommons.org/licenses/'+(record.licence.includes('SA')?'by-sa':'by')+'/'+record.licence.split(' ').at(-1)+'/'}>{record.licence}</a> : record.licence}. No clinical positioning photograph is claimed.</p>
  </figcaption>
 </figure>;
}
export function ExposureReferenceLibrary({initialId='chest-pa-erect', mode='reference', onPractise}:{
 initialId?:string; mode?:'reference'|'atlas'|'review'; onPractise?:(id:string)=>void;
}={}){
 const[start,setStart]=useState(initialId),entry=exposureReference(start);
 const real=radiographs[entry.id];
 const reading=projectionReading(entry.id);
 const regions = [...new Set(EXPOSURE_REFERENCE_LIBRARY.map(item => item.region))];
 const choices = mode==='atlas' ? EXPOSURE_REFERENCE_LIBRARY.filter(item => item.region===entry.region) : EXPOSURE_REFERENCE_LIBRARY;
 return <section className={`exposure-library exposure-library--${mode}`}>
  <div className="reference-library-head"><div><h2>{mode==='atlas'?'Anatomy atlas':mode==='review'?'Reference for '+entry.title:'Examination guidance'}</h2></div>
   {mode==='atlas' && <label>Anatomical region<select aria-label="Anatomical region" value={entry.region} onChange={e=>{const first=EXPOSURE_REFERENCE_LIBRARY.find(item=>item.region===e.target.value);if(first)setStart(first.id)}}>{regions.map(region=><option key={region}>{region}</option>)}</select></label>}
   {mode!=='review' && <label>Projection<select aria-label="Projection" value={entry.id} onChange={e=>setStart(e.target.value)}>{choices.map(x=><option key={x.id} value={x.id}>{x.title}</option>)}</select></label>}
  </div>
  {mode==='atlas' && <><nav className="reference-region-nav" aria-label="Browse anatomical regions">{regions.map(region=><button key={region} type="button" aria-pressed={region===entry.region} onClick={()=>{const first=EXPOSURE_REFERENCE_LIBRARY.find(item=>item.region===region);if(first)setStart(first.id)}}>{region}</button>)}</nav><div className="reference-projection-nav" role="group" aria-label="Available projections">{choices.map(item=><button key={item.id} type="button" aria-pressed={entry.id===item.id} onClick={()=>setStart(item.id)}>{item.projection}<small>{radiographs[item.id]?"Clinical image":"Written guidance"}</small></button>)}</div></>}
  {mode==='atlas'&&<div className="atlas-stepper" aria-label="Projection navigation"><button disabled={choices[0]?.id===entry.id} onClick={()=>setStart(choices[choices.findIndex(c=>c.id===entry.id)-1].id)}>Previous view</button><span>{choices.findIndex(c=>c.id===entry.id)+1} / {choices.length}</span><button disabled={choices.at(-1)?.id===entry.id} onClick={()=>setStart(choices[choices.findIndex(c=>c.id===entry.id)+1].id)}>Next view</button></div>}
  <div className="reference-exam-banner"><div><p className="reference-image-kind">{entry.region} / {entry.projection}</p><h3>{entry.title}</h3><p>{real?"Clinical reference available":"Written reference available — clinical image pending"}</p></div>{onPractise && <button type="button" onClick={()=>onPractise(entry.id)}>Practise {entry.title}</button>}</div>
  <section className="reference-images-section" aria-label="Projection-specific examples">
   <h3>{real?'Real radiograph and positioning guidance':'Positioning and collimation references'}</h3>
   {real?<div className="reference-real-grid">
    <ClinicalRadiograph key={entry.id} examId={entry.id} title={entry.title} record={real}/>
    <article className="reference-position-steps"><h4>How to position the patient</h4>
      <p>This is written positioning guidance, not a photo of the patient or the detector. For procedures requiring adjustment, consult your department's approved technique and Clark’s.</p>
      <ol>{entry.positioning.map(step=><li key={step}>{step}</li>)}</ol>
      <h4>Centring point</h4><p>{entry.centringPoint}</p>
      <h4>Collimation / area of interest</h4><p>{entry.areaOfInterest}</p>
     </article>
   </div>:<><p className="reference-source-note">A labelled clinical image is not yet available in Bucky Lab for this projection.</p>
    {reading && <p><a href={reading.url} target="_blank" rel="noopener noreferrer">Open {entry.title} reference</a> · {reading.publisher}, {reading.section}.</p>}
    {mode==='reference' && <div className="reference-visuals">
     {entry.positionImage&&<ReferenceIllustration key={entry.positionImage} src={entry.positionImage} alt={`${entry.title}: unverified positioning schematic`} caption="Unverified schematic only — not a clinically accurate photograph."/>}
     {entry.collimationImage&&<ReferenceIllustration key={entry.collimationImage} src={entry.collimationImage} alt={`${entry.title}: schematic of collimation and centring`} caption="Diagrammatic collimation and central-ray illustration — not to scale."/>}
    </div>}</>}
  </section>
  <article className="visual-teaching-card"><h3>Why this projection is selected</h3><p>{entry.projection.toLowerCase().includes('lateral')?'A lateral projection shows depth relationships that are superimposed on frontal images. Assess the specific superimposition criteria below; patient rotation can conceal or imitate malalignment.':entry.projection.toLowerCase().includes('oblique')||entry.projection.toLowerCase().includes('mortise')?'An oblique projection deliberately changes overlap to demonstrate selected joint spaces or cortical margins. The required degree of rotation depends on the anatomy and clinical question.':'A frontal projection demonstrates alignment and coverage in the selected plane. A second view, when justified, can reveal depth relationships obscured by superimposition.'}</p><h4>Connect positioning to the image</h4><p>Centre using {entry.centringPoint} The field must include {entry.areaOfInterest} Assess {entry.rotationChecks[0]} If the required anatomy is missing, post-processing cannot restore unexposed structures; evaluate whether a repeat is justified.</p></article>
  <div className="reference-summary"><article><h3>Centring</h3><p>{entry.centringPoint}</p></article><article><h3>Area of interest</h3><p>{entry.areaOfInterest}</p></article></div>
  <div className="reference-teaching-grid">
   <article><h3>Positioning</h3><ul>{entry.positioning.map(x=><li key={x}>{x}</li>)}</ul></article>
   <article><h3>Expected anatomy</h3><ul>{entry.expectedAnatomy.map(x=><li key={x}>{x}</li>)}</ul></article>
   <article><h3>Check for rotation</h3><ul>{entry.rotationChecks.map(x=><li key={x}>{x}</li>)}</ul></article>
   <article><h3>Image evaluation criteria</h3><ul>{entry.qualityChecks.map(x=><li key={x}>{x}</li>)}</ul></article>
  </div>
  {projectionExposure(entry.id)&&<ProjectionExposureDetails key={entry.id} guide={projectionExposure(entry.id)!} compact/>}
  <p className="reference-source-note">{entry.sourceNote}</p>
 </section>;
}
