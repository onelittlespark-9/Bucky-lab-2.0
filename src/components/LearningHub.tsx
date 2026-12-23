import {searchable} from '../i18n/locale';
import {AdditionalAnatomy} from './AdditionalAnatomy';
import {lazy, Suspense, useEffect, useRef, useState, type ReactNode} from 'react';
import {LEARNING_MODULES} from '../core/learning-library';
import {LEARNING_VISUALS, type LearningVisual} from '../core/learning-visuals';
import './LearningVisuals.css';
import {PhysicsFigure} from './PhysicsFigures';
import {VisualConcepts} from './VisualTeaching';
import {ExposureReferenceLibrary} from './ExposureReferenceLibrary';
import {ProjectionExposureGuide} from './ProjectionExposureGuide';

const RadiographyCurriculum = lazy(() => import('./RadiographyCurriculum'));
const PositionFixLab=lazy(()=>import('./PositionFixLab'));
const ImagingPhysicsCourse = lazy(() => import('./ImagingPhysicsCourse'));

const AREAS = [
  {id: 'curriculum', title: 'Clinical radiography: from referral to image review', summary: 'Learn to position patients, select exposures, review images using PLATECAANN and work safely.'},
  {id: 'physics-course', title: 'Imaging Physics from Atoms to Advanced Modalities', summary: 'Study atoms, X-ray production, CT, ultrasound, MRI, fluoroscopy and nuclear medicine.'},
  ...LEARNING_MODULES.map(m => ({id: m.topic, title: m.title, summary: m.summary})),
  {id:'position-fix',title:'Position Fix',summary:'Correct common positioning errors and compare live simulated X-rays for the knee, wrist, ankle and foot.'},
  {id: 'reference', title: 'Examination reference', summary: 'Find written positioning, centring, collimation and image evaluation guidance by projection.'},
  {id: 'reporting', title: 'Image critique & reporting', summary: 'Review reconstructed X-rays, compare clinical references and practise deciding when a repeat is justified.'},
];

const LEARNING_GROUPS=[{title:'Anatomy & image interpretation',ids:['anatomy','pathology','reporting']},{title:'Positioning & practical skills',ids:['positioning','position-fix','reference','room']},{title:'Image production & physics',ids:['exposure','physics']},{title:'Explore in depth',ids:['curriculum','physics-course']}];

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
  const matches=AREAS.filter(a=>searchable(a.title,a.summary).includes(search.trim().toLowerCase()));
  const [referenceProjection,setReferenceProjection]=useState('chest-pa-erect');
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {title.current?.focus(); window.scrollTo(0, 0);}, [area]);
  const selected = AREAS.find(a => a.id === area);
  const module = LEARNING_MODULES.find(m => m.topic === area);
  return <section className="learning-hub" aria-labelledby="learning-title">
    {selected && <button className="back-link" onClick={() => setArea(null)}>← All learning areas</button>}
    <p className="eyebrow">LEARNING</p>
    <h1 ref={title} id="learning-title" tabIndex={-1}>{selected?.title ?? 'Choose a learning area'}</h1>
    <p className="page-intro">{selected?.summary ?? 'Choose a subject, review clinical examples and practise the corresponding examination.'}</p>
    {!selected && <div className="learning-directory"><label className="learning-search">Search learning topics<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Anatomy, exposure, positioning…"/></label>
      {LEARNING_GROUPS.map(group=>{const topics=group.ids.map(id=>matches.find(a=>a.id===id)).filter(a=>a!==undefined);return topics.length>0&&<section key={group.title} className="learning-topic-group" aria-label={group.title}><h2>{group.title}</h2><div className="area-grid">{topics.map(a=><button className="area-card" data-learning-area={a.id} key={a.id} onClick={()=>{setSearch('');setArea(a.id)}}>
      <img className="learning-card-preview" src={(LEARNING_VISUALS[a.id==='position-fix'?'positioning':a.id]?.[0].src ?? (a.id==='curriculum'?'/learning/reporting-quality.svg':'/learning/physics-beam.svg'))} alt="" loading="lazy" decoding="async"/>
      <span className="learning-topic-card-copy"><strong>{a.title}</strong><span>{a.summary}</span><span className="area-link">Open area →</span></span>
      </button>)}</div></section>})}
      {!matches.length&&<p role="status">No learning topics match your search.</p>}
    </div>}
    {area==='position-fix'&&<Suspense fallback={<p role="status">Loading positioning exercises…</p>}><PositionFixLab onPractise={onPractiseProjection}/></Suspense>}
    {area==='reporting'&&<Suspense fallback={<p role="status">Loading image review…</p>}><RadiographyCurriculum imageReviewOnly/></Suspense>}
    {area&&area!=='pathology'&&area!=='curriculum'&&area!=='physics-course'&&area!=='position-fix'&&<VisualConcepts key={area} area={area}/>}
    {area === 'anatomy' && <><ExposureReferenceLibrary mode="atlas" onPractise={onPractiseProjection}/><AdditionalAnatomy/></>}
    {(area === 'curriculum' || area === 'physics-course') && <Suspense fallback={<p role="status">Loading lesson…</p>}>
      {area === 'curriculum' ? <RadiographyCurriculum/> : <ImagingPhysicsCourse/>}
    </Suspense>}
    {area && LEARNING_VISUALS[area] && area !== 'anatomy' && area !== 'pathology' && area !== 'reference' && <VisualExamples items={LEARNING_VISUALS[area]}/>}
    {area==='room'&&<PhysicsFigure kind="room"/>}
    {area==='physics'&&<><PhysicsFigure kind="tube"/><PhysicsFigure kind="interaction"/></>}
    {area==='exposure'&&<PhysicsFigure kind="geometry"/>}
    {module && area !== 'pathology' && <article className="learning-topic learning-detail"><h2>{module.title}</h2>
      <ul>{module.points.map(point => <li key={point}>{point}</li>)}</ul>
    </article>}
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
      {area==='positioning'&&<button onClick={()=>setArea('position-fix')}>Open Position Fix</button>}
      <button onClick={() => setArea('reference')}>Browse examination reference</button>
      <button onClick={onXray}>Choose an X-ray examination</button>
    </div>}
    {area === 'reporting' && <article className="learning-detail"><h2>Review an acquired image</h2>
      <p>Choose an examination, position the patient and expose an image. After a fully manual exposure, record your independent judgement to unlock a review of positioning, anatomy coverage, centring, collimation, rotation, exposure and artefacts.</p>
      <p>Practise describing the finding, its location and your recommended next action.</p>
      <button onClick={onXray}>Choose an X-ray examination</button>
    </article>}
  </section>;
}
