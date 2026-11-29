import {UKCurriculum} from './UKCurriculum';
import {UK_CURRICULUM,type TopicKey} from '../core/uk-curriculum';
import {AdditionalAnatomy} from './AdditionalAnatomy';
import {useEffect, useRef, useState, type ReactNode} from 'react';
import {LEARNING_MODULES} from '../core/learning-library';
import {LEARNING_VISUALS, type LearningVisual} from '../core/learning-visuals';
import './LearningVisuals.css';
import {ExposureReferenceLibrary} from './ExposureReferenceLibrary';
import {ProjectionExposureGuide} from './ProjectionExposureGuide';

const AREAS = [
  ...LEARNING_MODULES.map(m => ({id: m.topic, title: m.title, summary: m.summary})),
  {id: 'reference', title: 'Examination reference', summary: 'Find written positioning, centring, collimation and image evaluation guidance by projection.'},
  {id: 'reporting', title: 'Image critique & reporting', summary: 'PLATECAANN, systematic evaluation, repeat decisions and clinical communication.'},
  {id:'terminology',title:'Radiographic terminology',summary:'UK anatomical directions, projections, movement, imaging findings and dose terminology.'},
];

const LEARNING_GROUPS=[{title:'Anatomy & image interpretation',ids:['anatomy','pathology','reporting','terminology']},{title:'Positioning & practical skills',ids:['positioning','reference','room']},{title:'Image production & physics',ids:['exposure','physics']}];

function LearningExample({item}: {item: LearningVisual}) {
  const [labelled,setLabelled]=useState(true);
  const sourced=item.kind==='clinical'||item.kind==='photograph'||item.kind==='derived';
  return <figure className={sourced?'learning-example learning-example--clinical':'learning-example'}>
    {sourced?<div className="learning-clinical-stage">
      <div className="learning-clinical-image-wrap">
        <img className="learning-example-image learning-clinical-image" src={item.src} alt={item.alt} loading="eager" decoding="async"/>
        {labelled&&item.markers?.map((m,i)=><span className="learning-clinical-marker" key={m.label}
          style={{left:`${m.x}%`,top:`${m.y}%`}} title={m.label} aria-label={m.label}>{i+1}</span>)}
      </div>
    </div>:<img className="learning-example-image" src={item.src} alt={item.alt} loading="eager" decoding="async"/>}
    <figcaption>
      <strong>{item.title}</strong><p>{item.caption}</p>
      {sourced&&<>
        {item.markers&&<div className="learning-clinical-key">
          <button type="button" aria-pressed={labelled} onClick={()=>setLabelled(v=>!v)}>{labelled?'Hide':'Show'} anatomy pointers</button>
          <ol>{item.markers.map(m=><li key={m.label}>{m.label}</li>)}</ol>
        </div>}
        <p className="learning-clinical-credit">{item.kind==='photograph'?'Real photograph':item.kind==='derived'?'Digitally modified teaching image':'Published clinical image'}: {item.source?.author}. <a href={item.source?.url} target="_blank" rel="noopener noreferrer">View source</a> · {item.source?.licence}. These examples are not produced by the simulator.</p>
      </>}
    </figcaption>
  </figure>;
}
function VisualExamples({items}: {items: LearningVisual[]}) {
  const clinical=items.some(item=>item.kind!=='schematic'&&!!item.kind);
  return <section className="learning-visual-section" aria-label="Teaching images and examples">
    <h2>Visual examples</h2>
    <div className={clinical?'learning-visual-grid learning-visual-grid--clinical':'learning-visual-grid'}>
      {items.map(item=><LearningExample key={item.title+item.src} item={item}/>)}
    </div>
    <p className="learning-visual-provenance">{clinical
      ?'Sourced photographs and clinical images are credited alongside their teaching purpose. Digitally derived comparisons are identified as simulations. Anatomical pointers are approximate, not validated radiological segmentations or measurements.'
      :'Generated educational teaching diagrams are illustrative and not to scale. They are not patient images or substitutes for validated clinical positioning references.'}</p>
  </section>;
}

export function LearningHub({pathology, onXray, onPractiseProjection,initialArea}: {
  initialArea?:string; pathology: ReactNode; onXray: () => void; onPractiseProjection:(id:string)=>void;
}) {
  const [area, setArea] = useState<string | null>(AREAS.some(a=>a.id===initialArea)?initialArea!:null);
  const [search,setSearch]=useState('');
  const matches=AREAS.filter(a=>`${a.title} ${a.summary} ${UK_CURRICULUM[a.id as TopicKey].lessons.map(l=>l.title).join(' ')}`.toLowerCase().includes(search.trim().toLowerCase()));
  const [referenceProjection,setReferenceProjection]=useState('chest-pa-erect');
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {title.current?.focus(); window.scrollTo(0, 0);}, [area]);
  const selected = AREAS.find(a => a.id === area);
  return <section className="learning-hub" aria-labelledby="learning-title">
    {selected && <button className="back-link" onClick={() => setArea(null)}>← All learning areas</button>}
    <p className="eyebrow">LEARNING</p>
    <h1 ref={title} id="learning-title" tabIndex={-1}>{selected?.title ?? 'Choose a learning area'}</h1>
    <p className="page-intro">{selected?.summary ?? 'UK postgraduate plain radiography study: structured lessons, clinical reasoning, critical enquiry and projection-specific practice.'}</p>
    {!selected && <div className="learning-directory"><label className="learning-search">Search learning topics<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Anatomy, exposure, positioning…"/></label>
      {LEARNING_GROUPS.map(group=>{const topics=group.ids.map(id=>matches.find(a=>a.id===id)).filter(a=>a!==undefined);return topics.length>0&&<section key={group.title} className="learning-topic-group" aria-label={group.title}><h2>{group.title}</h2><div className="area-grid">{topics.map(a=><button className="area-card" key={a.id} onClick={()=>{setSearch('');setArea(a.id)}}>
      <img className="learning-card-preview" src={(LEARNING_VISUALS[a.id]??LEARNING_VISUALS.anatomy)[0].src} alt="" loading="lazy" decoding="async"/>
      <span className="learning-topic-card-copy"><strong>{a.title}</strong><span>{a.summary}</span><span className="area-link">Open area →</span></span>
      </button>)}</div></section>})}
      {!matches.length&&<p role="status">No learning topics match your search.</p>}
    </div>}
    {area === 'anatomy' && <><ExposureReferenceLibrary mode="atlas" onPractise={onPractiseProjection}/><AdditionalAnatomy/></>}
    {area && area !== 'anatomy' && area !== 'pathology' && area !== 'reference' && LEARNING_VISUALS[area] && <VisualExamples items={LEARNING_VISUALS[area]}/>}
    {selected&&<UKCurriculum key={selected.id} topic={selected.id as TopicKey}/>}
    {area === 'anatomy' && <article className="learning-detail"><h2>Anatomy labelling</h2>
      <p>Review the published radiographic anatomy and labels above, then practise the corresponding projection in the radiography workspace.</p>
      <div className="learning-actions"><button onClick={onXray}>Choose an X-ray examination</button></div>
    </article>}
    {area === 'pathology' && <>{pathology}<details className="pathology-search-reminder"><summary>Systematic search reminder</summary>
      <ul><li>Inspect the complete image before focusing on the suspected abnormality.</li><li>Describe location, morphology and effect on adjacent structures.</li><li>Reveal the findings after forming an initial interpretation.</li></ul>
    </details></>}
    {area === 'exposure' && <ProjectionExposureGuide onReference={id=>{setReferenceProjection(id);setArea('reference')}} onPractise={onPractiseProjection}/>}
    {area === 'reference' && <ExposureReferenceLibrary key={referenceProjection} initialId={referenceProjection}/>}
    {(area === 'positioning' || area === 'exposure' || area === 'room') && <div className="learning-actions">
      <button onClick={() => setArea('reference')}>Browse examination reference</button>
      <button onClick={onXray}>Choose an X-ray examination</button>
    </div>}
    {area === 'reporting' && <article className="learning-detail"><h2>Review an acquired image</h2>
      <p>Choose an examination, position the patient and expose an image. The image critique area then opens for review of positioning, anatomy coverage, centring, collimation, rotation, exposure and artefacts.</p>
      <p>Structured report entry is not yet available.</p>
      <button onClick={onXray}>Choose an X-ray examination</button>
    </article>}
  </section>;
}
