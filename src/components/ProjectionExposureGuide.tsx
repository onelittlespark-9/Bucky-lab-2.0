import {Fragment,useState} from 'react';
import {PROJECTION_EXPOSURE_GUIDES,projectionExposure,type ProjectionExposureGuide} from '../core/projection-exposures';
import reviewed from '../core/real-radiograph-manifest.json';
import './ProjectionExposureGuide.css';

interface RealImage {file:string;author:string;licence:string;note:string;sourceUrl:string}
const radiographs:Record<string,RealImage>=reviewed;
const regions=[...new Set(PROJECTION_EXPOSURE_GUIDES.map(p=>p.region))];

function ProjectionExample({guide}:{guide:ProjectionExposureGuide}){
 const record=radiographs[guide.id];
 const chest=guide.id==='chest-pa-erect';
 if(!record&&!chest)return <p className="exposure-unavailable-example">An authentic, projection-matched radiograph has not yet been added for this examination. The exposure guidance and quality criteria remain available; no substitute anatomy image is shown.</p>;
 const source=chest?'/clinical-reference/chest-pa-normal.jpg':`/clinical-reference/${guide.id}.jpg`;
 const credit=chest?{name:'Mikael Häggström',url:'https://commons.wikimedia.org/wiki/File:Normal_posteroanterior_(PA)_chest_radiograph_(X-ray).jpg',licence:'CC0 1.0'}:{name:record.author,url:record.sourceUrl,licence:record.licence};
 return <figure className="exposure-real-example">
  <img key={guide.id} src={source} loading="lazy" decoding="async" alt={`Real reference radiograph for ${guide.title}. Separate published clinical image, not a Bucky Lab simulated exposure.`}/>
  <figcaption>Real example of expected radiographic anatomy; this image was <strong>not</strong> acquired using the numerical teaching preset above. Image: {credit.name} · <a href={credit.url} target="_blank" rel="noopener noreferrer">source</a> · {credit.licence}.</figcaption>
 </figure>;
}

export function ProjectionExposureDetails({guide,compact=false}: {guide:ProjectionExposureGuide;compact?:boolean}){
 return <section className={compact?'projection-exposure-details projection-exposure-details--compact':'projection-exposure-details'} data-projection-exposure={guide.id}>
  <h3>{compact?'Exposure factors for this projection':'Exposure teaching preset'}</h3>
  <p className="exposure-strong-warning">Bucky Lab 2.0 simulator starting values for an average adult — <strong>not</strong> a clinical exposure chart or a patient-specific prescription. Use locally authorised techniques, radiographer judgement and IR(ME)R optimisation.</p>
  <div className="projection-exposure-factors">
   <div className="projection-exposure-factor" data-factor="kvp"><span>Tube potential</span><strong>{guide.preset.kVp} kVp</strong><small>Beam energy / penetration</small></div>
   <div className="projection-exposure-factor" data-factor="mas"><span>Tube charge-time product</span><strong>{guide.preset.mAs} mAs</strong><small>Photon output / noise</small></div>
   <div className="projection-exposure-factor" data-factor="sid"><span>Source–image distance</span><strong>{guide.preset.sidCm} cm</strong><small>Geometry and beam fluence</small></div>
   <div className="projection-exposure-factor" data-factor="grid"><span>Grid preset</span><strong>{guide.preset.grid?'On':'Off'}</strong><small>Scatter control setting</small></div>
   <div className="projection-exposure-factor" data-factor="aec"><span>AEC flag</span><strong>{guide.preset.aec?'On':'Off'}</strong><small>Simulator configuration</small></div>
  </div>
  <p className="exposure-aec-note">{guide.preset.aec
   ?'AEC is flagged in the stored preset. On real equipment, selected chambers, anatomy and backup limits determine termination; this mAs is a simulator example, not a predicted delivered mAs.'
   :'No AEC flag is set in this simulator preset. This does not mean real equipment must use manual exposure for this examination.'}</p>
  <div className="projection-exposure-grid">
   <article><h4>Projection-specific considerations</h4><p>{guide.learningFocus}</p><p>{guide.anatomicalConsideration}</p></article>
   <article><h4>Geometry and centring</h4><dl>
    <dt>Receptor</dt><dd>{guide.detector}</dd>
    <dt>Beam</dt><dd>{guide.beam}</dd>
    <dt>Tube angle</dt><dd>{guide.tubeAngleDeg}° (simulator setting)</dd>
    <dt>Breathing</dt><dd>{guide.respiration==='arrested-inspiration'?'Hold on inspiration':guide.respiration==='arrested-expiration'?'Hold on expiration':'No specific instruction stored'}</dd>
    <dt>Centre</dt><dd>{guide.centringPoint}</dd>
   </dl></article>
   <article><h4>Image-quality checks</h4><ul>{guide.qualityChecks.map(check=><li key={check}>{check}</li>)}</ul></article>
   <article><h4>Anatomical coverage</h4><p>{guide.areaOfInterest}</p><p>Check patient habitus, pathology, immobilisation, receptor and equipment limitations before selecting a real clinical technique.</p></article>
  </div>
 </section>;
}



const UKHSA_NDRL:Record<string,number>={'abdomen-ap-supine':1.7,'chest-ap':0.092,'chest-lateral-erect':0.34,'chest-pa-erect':0.077,'cspine-ap':0.096,'cspine-lateral':0.11,'hand-pa':0.022,'knee-ap':0.054,'knee-lateral':0.056,'lspine-ap':1.4,'lspine-lateral':2.1,'pelvis-ap':1.6,'shoulder-ap':0.090,'tspine-ap':0.61,'tspine-lateral':0.95};
const NDRL_URL='https://www.gov.uk/government/publications/diagnostic-radiology-national-diagnostic-reference-levels-ndrls/ndrl';
function UKDoseLearning({guide}:{guide:ProjectionExposureGuide}){
 const [kerma,setKerma]=useState(''),[area,setArea]=useState(''),[ei,setEi]=useState(''),[target,setTarget]=useState('');
 const valid=(s:string)=>s.trim()!==''&&Number.isFinite(Number(s))&&Number(s)>0;
 const kap=valid(kerma)&&valid(area)?Number(kerma)*Number(area)/1000:null;
 const di=valid(ei)&&valid(target)?10*Math.log10(Number(ei)/Number(target)):null;
 const drl=UKHSA_NDRL[guide.id];
 return <section className="projection-exposure-details" aria-label="UK dose and exposure index learning">
 <h3>UK dose and exposure index learning</h3>
 <p>{drl===undefined?'No directly matching adult single-projection national reference level is mapped here. Consult the published table and local DRLs.':<>UKHSA adult single-projection NDRL: <strong>{drl} Gy·cm²</strong> (2025).</>} <a href={NDRL_URL} target="_blank" rel="noreferrer">UKHSA Table 4</a> · Crown copyright, Open Government Licence v3.0.</p>
 <p>DRLs are optimisation benchmarks for groups, not individual dose limits or exposure targets. Do not derive patient dose from a DRL.</p>
 <div className="projection-exposure-grid"><article><h4>DAP / KAP calculator</h4><p>Enter measured incident air kerma and field area at the same plane, or hypothetical teaching values.</p>
 <label>Air kerma (mGy)<input type="number" min="0" step="any" value={kerma} onChange={e=>setKerma(e.target.value)}/></label><label>Field area (cm²)<input type="number" min="0" step="any" value={area} onChange={e=>setArea(e.target.value)}/></label><p aria-live="polite">KAP: {kap===null?'Enter both values':kap.toPrecision(4)+' Gy·cm²'}</p></article>
 <article><h4>Exposure index and deviation index</h4><p>Enter a measured IEC-style EI and the locally established target EI. This is not an estimate from the teaching radiograph.</p><label>Exposure index<input type="number" min="0" step="any" value={ei} onChange={e=>setEi(e.target.value)}/></label><label>Target exposure index<input type="number" min="0" step="any" value={target} onChange={e=>setTarget(e.target.value)}/></label><p aria-live="polite">DI: {di===null?'Enter both values':di.toFixed(2)}</p></article></div>
 <p>Learning objectives: justify and optimise exposure, evaluate image quality, document repeat decisions and recognise the limitations of dose indicators. <a href="https://www.hcpc-uk.org/standards/standards-of-proficiency/radiographers/" target="_blank" rel="noreferrer">HCPC standards</a> · <a href="https://www.gov.uk/government/publications/ionising-radiation-medical-exposure-regulations-2017-guidance" target="_blank" rel="noreferrer">IR(ME)R guidance</a>. Northern Ireland has separate regulations.</p>
 </section>
}

type TechniqueAttempt={ratio:number;kv:number;mas:number;ma:number;sid:number;time:number;thickness:number;motion:boolean;grid:boolean;noise:number;output:number;blur:number;cast:boolean;scenario:string;decision?:'accepted'|'repeat'};
const teachingScenarios=[
 ['standard','Average adult'],['larger','Increased tissue thickness'],['smaller','Reduced tissue thickness'],
 ['motion','Difficulty remaining still'],['cast','Additional immobilisation material'],
] as const;

function TechniquePractice({guide}:{guide:ProjectionExposureGuide}){
 const [kv,setKv]=useState(guide.preset.kVp),[mas,setMas]=useState(guide.preset.mAs),[ma,setMa]=useState(200),[sid,setSid]=useState(guide.preset.sidCm),[grid,setGrid]=useState(guide.preset.grid);
 const [scenario,setScenario]=useState('standard'),[thickness,setThickness]=useState(0),[motion,setMotion]=useState(false),[cast,setCast]=useState(false);
 const [attempts,setAttempts]=useState<TechniqueAttempt[]>([]);
 const [imageState,setImageState]=useState<'loading'|'ready'|'error'>('loading'),[imageTry,setImageTry]=useState(0);
 const [hasResult,setHasResult]=useState(false);
 const result=hasResult?attempts.at(-1):undefined;
 const decision=result?.decision;
 const record=radiographs[guide.id],chest=guide.id==='chest-pa-erect';
 const src=chest?'/clinical-reference/chest-pa-normal.jpg':record?'/clinical-reference/'+guide.id+'.jpg':null;
 const output=(mas/guide.preset.mAs)*Math.pow(kv/guide.preset.kVp,2)*Math.pow(guide.preset.sidCm/sid,2);
 const ratio=output*Math.exp(-0.12*thickness)*(cast?0.7:1)*(grid===guide.preset.grid?1:grid?0.4:2.5);
 function chooseScenario(next:string){setScenario(next);setThickness(next==='larger'?6:next==='smaller'?-4:0);setMotion(next==='motion');setCast(next==='cast');setHasResult(false)}
 function decide(next:'accepted'|'repeat'){setAttempts(old=>old.map((a,i)=>i===old.length-1?{...a,decision:next}:a))}
 const totalOutput=attempts.reduce((sum,a)=>sum+a.output,0);
 function expose(){
  if(!src||imageState!=='ready')return;
  const time=1000*mas/ma;
  const current:TechniqueAttempt={ratio,kv,mas,ma,sid,time,thickness,motion,grid,output,blur:motion?Math.min(5,time/35):0,cast,
   noise:Math.min(0.55,0.08/Math.sqrt(Math.max(0.02,ratio))),scenario:teachingScenarios.find(([id])=>id===scenario)?.[1]??teachingScenarios[0][1]};
  setAttempts(old=>[...old,current]);
  setHasResult(true);
 }
 function retryImage(){setImageState('loading');setImageTry(old=>old+1);}
 const technique=(attempt:TechniqueAttempt)=>attempt.kv+' kVp · '+attempt.mas+' mAs · '+attempt.sid+' cm · '+(attempt.grid?'Grid':'No grid');
 const conditions=(attempt:TechniqueAttempt)=>[
  'Thickness change: '+(attempt.thickness>0?'+':'')+attempt.thickness+' cm',
  'Motion '+(attempt.motion?'on':'off'),
  attempt.cast?'Added material':'No added material',
 ].join(' · ');
 function reset(){setKv(guide.preset.kVp);setMas(guide.preset.mAs);setMa(200);setSid(guide.preset.sidCm);setGrid(guide.preset.grid);setHasResult(false);setAttempts([]);chooseScenario('standard')}
 const controls=[{label:'Tube potential (kVp)',value:kv,min:40,max:150,step:1,set:setKv},{label:'Tube charge (mAs)',value:mas,min:0.1,max:Math.max(100,guide.preset.mAs*2),step:0.1,set:setMas},{label:'Source–image distance (cm)',value:sid,min:70,max:200,step:5,set:setSid}];
 return <section className="technique-practice" aria-label="Interactive technique practice" style={{border:'1px solid #365b74',borderRadius:12,padding:16,margin:'16px 0'}}>
 <h3>Technique simulator · {guide.title}</h3>
 <p>Manual exposure exercise. Adjust the technique, expose and evaluate the result. This is a reference-image demonstration, not a patient-specific physics simulation.</p>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,260px),1fr))',gap:16}}>
 <div className="technique-console" style={{display:'grid',gap:12,alignContent:'start',minWidth:0}}><h4>1. Patient scenario</h4><label>Scenario<select aria-label="Patient scenario" value={scenario} onChange={e=>chooseScenario(e.target.value)}>{teachingScenarios.map(([id,label])=><option value={id} key={id}>{label}</option>)}</select></label><label>Relative tissue thickness: {thickness>0?'+':''}{thickness} cm<input aria-label="Relative tissue thickness" type="range" min={-8} max={12} step={1} value={thickness} onChange={e=>setThickness(Number(e.target.value))}/></label><label><input type="checkbox" checked={motion} onChange={e=>setMotion(e.target.checked)}/> Motion risk</label><label><input type="checkbox" checked={cast} onChange={e=>setCast(e.target.checked)}/> Additional attenuating material</label><h4>2. Acquisition console</h4>
 {controls.map(c=><label key={c.label} style={{display:'grid',gap:4,minWidth:0}}>{c.label}: <strong>{Number(c.value.toFixed(2))}</strong><input type="range" aria-label={c.label} min={c.min} max={c.max} step={c.step} value={c.value} onChange={e=>c.set(Number(e.target.value))} style={{width:'100%',minWidth:0}}/></label>)}
 <label><input type="checkbox" checked={grid} onChange={e=>setGrid(e.target.checked)}/> Anti-scatter grid</label>
 <details><summary>Advanced settings</summary><label>Tube current (mA): <strong>{ma}</strong><input type="range" aria-label="Tube current (mA)" min={25} max={800} step={25} value={ma} onChange={e=>setMa(Number(e.target.value))}/></label><p>Exposure time: {(1000*mas/ma).toFixed(1)} ms</p>{result&&<p>Reviewed exposure used {result.ma} mA for {result.time.toFixed(1)} ms.</p>}</details>
 <div className="projection-exposure-actions"><button type="button" onClick={expose} disabled={!src||imageState!=='ready'}>Expose teaching image</button><button type="button" onClick={reset}>Reset technique</button></div>
 {src&&imageState==='error'&&<div><p role="alert">The clinical reference could not load. Your technique settings are unchanged.</p><button type="button" onClick={retryImage}>Retry reference image</button></div>}{!src&&<p>Clinical reference unavailable for this projection. Technique controls remain available; image exposure is disabled rather than showing unrelated anatomy.</p>}
 </div>
 <div style={{minWidth:0,background:'#050e19',padding:12,borderRadius:8}}>
 <h4>3. {result?'Review teaching exposure':'Reference radiograph'}</h4>
 {src&&imageState==='loading'&&<p role="status">Loading the projection reference…</p>}
 {src&&imageState!=='error'&&<div style={{position:'relative',overflow:'hidden'}}><img key={imageTry} src={src} onLoad={()=>setImageState('ready')} onError={()=>setImageState('error')} alt={guide.title+' clinical reference'} style={{display:'block',width:'100%',height:'auto',filter:result?'contrast('+Math.max(0.65,Math.min(1.65,guide.preset.kVp/result.kv*(result.grid===guide.preset.grid?1:result.grid?1.1:0.85)))+') blur('+result.blur+'px)':'none'}}/>{result&&<svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" style={{position:'absolute',inset:0,width:'100%',height:'100%',opacity:result.noise,pointerEvents:'none',mixBlendMode:'soft-light'}}><filter id={'noise-'+guide.id}><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="3" seed="42"/></filter><rect width="100" height="100" filter={'url(#noise-'+guide.id+')'}/></svg>}</div>}
 {result&&<div aria-live="polite"><p data-testid="technique-acquired-settings"><strong>Acquired settings:</strong> {technique(result)}</p><p data-testid="technique-acquired-conditions"><strong>Acquired conditions:</strong> {conditions(result)}</p><p>Relative receptor exposure estimate: <strong>{result.ratio.toFixed(2)} × preset</strong></p><p>Illustrative deviation: {(10*Math.log10(result.ratio)).toFixed(1)}</p><p>Exposure time: {result.time.toFixed(1)} ms</p><p>Relative incident output: {result.output.toFixed(2)} × preset</p>{result.cast&&<p>Additional material reduces the illustrative receptor exposure; the source radiograph does not depict a cast.</p>}{result.blur>0&&<p>Motion blur is demonstrated; consider shorter exposure time.</p>}<p>{result.ratio<0.8?'Reduced receptor exposure may increase quantum noise.':result.ratio>1.25?'Increased receptor exposure may represent unnecessary radiation exposure.':'Relative exposure is near the teaching preset.'}</p><p>These are approximate relative teaching estimates, not calibrated EI, DI or patient dose. Digital brightness is not a reliable indicator of exposure.</p><div className="projection-exposure-actions"><button type="button" onClick={()=>decide('accepted')} aria-pressed={decision==='accepted'}>Accept</button><button type="button" onClick={()=>decide('repeat')} aria-pressed={decision==='repeat'}>Repeat</button></div>{decision&&<p>{decision==='accepted'?'Accepted for this exercise; review anatomical coverage and image quality before clinical acceptance.':'Adjust the settings and expose again.'}</p>}</div>}
 </div></div>
 <section aria-label="Exposure attempt history"><h4>4. Exposure history</h4><p>Attempts: {attempts.length} · Cumulative relative incident output: {totalOutput.toFixed(2)} × preset (not patient dose)</p>{attempts.length>0&&<ol>{attempts.map((a,i)=><li key={i}>
  <strong>{a.scenario}</strong><br/>
  <span>{technique(a)}</span><br/>
  <span>{conditions(a)}</span><br/>
  <span>{a.ratio.toFixed(2)} × receptor estimate · {a.time.toFixed(1)} ms</span><br/>
  <span>{a.decision==='accepted'?'Accepted':a.decision==='repeat'?'Repeat chosen':'Awaiting review'}</span>
 </li>)}</ol>}</section>
 </section>;
}

export function ProjectionExposureGuide({onReference,onPractise}:{onReference:(id:string)=>void;onPractise:(id:string)=>void}){
 const [region,setRegion]=useState(regions[0]);
 const options=PROJECTION_EXPOSURE_GUIDES.filter(g=>g.region===region);
 const [id,setId]=useState(PROJECTION_EXPOSURE_GUIDES[0].id);
 const guide=projectionExposure(id)??options[0];
 function changeRegion(next:string){
  const first=PROJECTION_EXPOSURE_GUIDES.find(g=>g.region===next);
  if(first){setRegion(next);setId(first.id);}
 }
 return <section className="projection-exposure-guide" aria-labelledby="projection-exposure-heading">
  <div className="projection-exposure-intro"><span className="panel-kicker">PROJECTION EXPOSURES</span>
   <h2 id="projection-exposure-heading">Technique simulator by examination</h2>
   <p>Explore the stored teaching technique for all {PROJECTION_EXPOSURE_GUIDES.length} projections. Each projection has its own values, centring details and image evaluation notes.</p>
  </div>
  <div className="projection-exposure-selectors">
   <label>Exposure anatomical area<select value={region} onChange={event=>changeRegion(event.target.value)}>{regions.map(value=><option key={value} value={value}>{value}</option>)}</select></label>
   <label>Exposure projection<select value={guide.id} onChange={event=>setId(event.target.value)}>{options.map(option=><option key={option.id} value={option.id}>{option.projection}</option>)}</select></label>
  </div>
  <div className="projection-exposure-choices" aria-label="Projections in this anatomical area">
   {options.map(option=><button type="button" key={option.id} aria-pressed={guide.id===option.id} className={guide.id===option.id?'active':''} onClick={()=>setId(option.id)}>{option.projection}</button>)}
  </div>
  <div className="projection-exposure-selected" data-exposure-id={guide.id}>
   <h3>{guide.title}</h3>
   <Fragment key={guide.id}>
    <TechniquePractice guide={guide}/>
    <ProjectionExposureDetails guide={guide}/>
    <UKDoseLearning guide={guide}/>
    <div className="projection-exposure-example"><h3>Projection-specific radiograph</h3><ProjectionExample guide={guide}/></div>
   </Fragment>
   <div className="projection-exposure-actions">
    <button type="button" onClick={()=>onReference(guide.id)}>View positioning reference for this projection</button>
    <button type="button" onClick={()=>onPractise(guide.id)}>Open this projection in the X-ray workspace</button>
   </div>
  </div>
 </section>;
}
