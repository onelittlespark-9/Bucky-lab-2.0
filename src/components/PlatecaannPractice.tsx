import {useEffect,useId,useRef,useState} from 'react';
import {REVIEW_BANK,REVIEW_STEPS,WORKED_REVIEW,WORKED_STEPS,type ReviewCase} from '../core/platecaann-practice';
import {ABDOMEN_LATERAL_EDGE_FRACTION,PA_REVIEW_LOWER_EDGE_MM} from '../core/learning-evidence';
import type {PaRotationGuide} from '../core/pa-rotation-guide';
import type {ReviewImage} from '../core/learning-radiograph';

function Recon({image,title,onReady,evidence,detail,marker}: {image:ReviewImage;title:string;onReady?:(ready:boolean)=>void;evidence?:'edge'|'strip'|'pa-removed'|'pa-edge'|'pa-rotation';detail?:boolean;marker?:'L'|'R'}) {
  const canvas=useRef<HTMLCanvasElement>(null),detailCanvas=useRef<HTMLCanvasElement>(null);
  const [guide,setGuide]=useState<PaRotationGuide|null>(null);
  const [phase,setPhase]=useState<'loading'|'ready'|'error'>('loading'),[retry,setRetry]=useState(0);
  useEffect(()=>{
    let active=true;
    void import('../core/learning-radiograph').then(m=>m.reconstructReviewImage(image)).then(({width,height,pixels,rotationGuide})=>{
      if(!active) return;
      const c=canvas.current,ctx=c?.getContext('2d');
      if(!c || !ctx) throw new Error('Image canvas unavailable');
      c.width=width;c.height=height;
      const frame=ctx.createImageData(width,height);
      frame.data.set(pixels);ctx.putImageData(frame,0,0);
      const crop=detailCanvas.current;
      if(crop){
        const x=Math.floor(width*.43),y=Math.floor(height*.48);
        crop.width=Math.ceil(width*.57)-x;crop.height=crop.width;
        crop.getContext('2d')?.drawImage(c,x,y,crop.width,crop.height,0,0,crop.width,crop.height);
      }
      setGuide(evidence==='pa-rotation'?rotationGuide??null:null);
      setPhase('ready');onReady?.(true);
    }).catch(()=>{if(active){setPhase('error');onReady?.(false);}});
    return ()=>{active=false;};
  },[image,retry,onReady,detail,evidence]);
  const pa=evidence==='pa-removed'||evidence==='pa-edge';
  const line=100*PA_REVIEW_LOWER_EDGE_MM/(canvas.current?.height??430);
  return <figure className="recon-figure" data-recon={image} data-state={phase}>
    <figcaption><strong>{title}</strong><small>Simulated plain-film projection · Bucky Lab anatomy</small></figcaption>
    {phase==='loading'&&<p role="status">Reconstructing X-ray…</p>}
    {phase==='error'&&<p role="alert">The simulator image could not load. <button type="button" onClick={()=>{setPhase('loading');setRetry(r=>r+1);}}>Retry X-ray</button></p>}
    <div className="recon-detector-frame">
      <canvas ref={canvas} hidden={phase!=='ready'} role="img" aria-label={title+', simulated X-ray'}/>
      {(evidence==='edge'||evidence==='strip')&&phase==='ready'&&<svg data-evidence={evidence} viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={evidence==='edge'?'Original beam edge':'Region available after opening the lateral jaw'}>
        {evidence==='strip'&&<rect x="0" y="0" width={100*ABDOMEN_LATERAL_EDGE_FRACTION} height="100" fill="#ffc45c" fillOpacity=".13"/>}
        <line x1={100*ABDOMEN_LATERAL_EDGE_FRACTION} x2={100*ABDOMEN_LATERAL_EDGE_FRACTION} y1="0" y2="100" stroke="#ffc45c" strokeWidth="2" strokeDasharray="7 5" vectorEffect="non-scaling-stroke"/>
      </svg>}
      {pa&&phase==='ready'&&<svg data-evidence={evidence} viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={evidence==='pa-removed'?'Original inferior field strip omitted in the second acquisition':'Raised lower beam edge'}>
        {evidence==='pa-removed'&&<rect x="0" y={line} width="100" height={100-line} fill="#ffc45c" fillOpacity=".15"/>}
        <line x1="0" x2="100" y1={line} y2={line} stroke="#ffc45c" strokeWidth="2" strokeDasharray="7 5" vectorEffect="non-scaling-stroke"/>
      </svg>}
      {guide&&phase==='ready'&&<RotationOverlay guide={guide}/>}
      {marker&&phase==='ready'&&<svg viewBox="0 0 240 300" data-teaching-marker={marker} role="img" aria-label={`Scenario acquisition-side marker: ${marker}`}>
        <rect x="9" y="9" width="23" height="27" rx="3" fill="#111"/>
        <text x="20.5" y="29" textAnchor="middle" fill="white" fontSize="20" fontWeight="bold">{marker}</text>
      </svg>}
    </div>
    {guide&&phase==='ready'&&<small data-testid="pa-rotation-gaps">Horizontal gaps, image left / right: {guide.gapsMm.map(n=>n.toFixed(1)).join(' / ')} mm on the simulated detector.</small>}
    {evidence==='pa-rotation'&&!guide&&phase==='ready'&&<small>Model landmarks unavailable for this image.</small>}
    {detail&&<div className="recon-grain-detail" hidden={phase!=='ready'}>
      <small>Matched centre detail · enlarged</small>
      <canvas ref={detailCanvas} data-noise-detail role="img" aria-label={title+', enlarged matching detail'}/>
    </div>}
  </figure>;
}

function RotationOverlay({guide}:{guide:PaRotationGuide}){
  const {width,height,clavicles:[left,right],spine}=guide;
  const y=Math.max(left.y,right.y,spine.y)+20;
  return <svg data-evidence="pa-rotation" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Gold rings: medial clavicles. Blue diamond: posterior T3 midline. Horizontal lines compare the two projected gaps.">
    <g fill="none" stroke="#ffc45c" strokeWidth="2">
      {[left,right].map(p=><g key={p.x}><circle cx={p.x} cy={p.y} r="5"/><path d={`M${p.x} ${p.y+6} V${y+4}`} strokeDasharray="3 3"/></g>)}
      <path d={`M${left.x} ${y} H${spine.x} M${spine.x} ${y} H${right.x}`}/>
    </g>
    <g fill="#9cddff" stroke="#152b38" strokeWidth="1">
      <path d={`M${spine.x} ${spine.y-5} l5 5 -5 5 -5 -5 Z`}/>
      <rect x={spine.x-1.5} y={y-6} width="3" height="12"/>
    </g>
  </svg>;
}

const clinical={
  'elbow-lateral':{title:'Published lateral elbow',author:'Mikael Häggström, MD',sourceUrl:'https://commons.wikimedia.org/wiki/File:X-ray_of_normal_elbow_by_lateral_projection.jpg',licence:'CC0 1.0',licenceUrl:'https://creativecommons.org/publicdomain/zero/1.0/'},
  'chest-pa-normal':{title:'Published PA chest',author:'Mikael Häggström',sourceUrl:'https://commons.wikimedia.org/wiki/File:Normal_posteroanterior_(PA)_chest_radiograph_(X-ray).jpg',licence:'CC0 1.0',licenceUrl:'https://creativecommons.org/publicdomain/zero/1.0/'},
};

const breathingSource='https://pmc.ncbi.nlm.nih.gov/articles/PMC13418388/#fig3';
const breathingFrames=[
  {id:'expiration',label:'Expiration',alt:'During expiration, the lung bases end closer to the dashed blue reference line.'},
  {id:'inspiration',label:'Inspiration',alt:'During inspiration, both lung bases extend farther below the dashed blue reference line.'},
] as const;

function PaBreathingComparison(){
  const [open,setOpen]=useState(false);
  const id=useId();
  return <div className="pa-breathing">
    <button type="button" aria-expanded={open} aria-controls={id} onClick={()=>setOpen(v=>!v)}>{open?'Hide':'Show'} breathing comparison</button>
    <section id={id} hidden={!open} aria-label="Published PA breathing comparison" data-pa-breathing>
      {open&&<>
        <h5>What changes when the patient breathes?</h5>
        <p>These PA frames show the same patient breathing. In the inspiration frame, the diaphragm sits lower. The dashed blue line is a reference, not a beam edge.</p>
        <div className="pa-breathing-pair">{breathingFrames.map(({id,label,alt})=><figure key={id}>
          <figcaption><strong>{label}</strong></figcaption>
          <a href={'/clinical-reference/pa-breathing/'+id+'.png'} target="_blank" rel="noreferrer" aria-label={'Enlarge '+label.toLowerCase()+' frame'}><img width={437} height={440} src={'/clinical-reference/pa-breathing/'+id+'.png'} alt={alt}/></a>
        </figure>)}</div>
        <p>Select either image to enlarge. In the simulator, moving the beam edge changes what is included, not the position of the diaphragm.</p>
        <small><a href={breathingSource} target="_blank" rel="noreferrer">Santibanez et al., CHEST Pulmonary (2024), Fig. 3E</a> · Cropped from the published normal-physiology example · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a></small>
      </>}
    </section>
  </div>;
}

function Comparison({c}:{c:ReviewCase}){
  const [compare,setCompare]=useState(false),[reference,setReference]=useState(false),[referenceError,setReferenceError]=useState(false);
  const source=c.clinical?clinical[c.clinical]:undefined;
  const abdomenEvidence=c.id==='abdomen-field',grainDetail=c.id==='chest-noise',paEvidence=c.id==='chest-lower-field',rotationEvidence=c.id==='chest-adequacy';
  return <div className="recon-compare">
    <button type="button" aria-expanded={compare} onClick={()=>setCompare(v=>!v)}>{compare?'Hide':'Show'} simulator comparison</button>
    {source&&<button type="button" aria-expanded={reference} onClick={()=>{setReferenceError(false);setReference(v=>!v);}}>{reference?'Hide':'Show'} clinical reference</button>}
    {compare&&<>{rotationEvidence&&<p><strong>Why the MSP matters:</strong> Turning the patient takes the median sagittal plane away from perpendicular to the detector. Here only patient rotation changes; centring, field and exposure settings stay fixed. Gold rings mark the model’s medial clavicle ends; the blue diamond marks its posterior T3 midline. Compare the horizontal gaps. These are model landmarks, not a threshold for repeating a clinical image.</p>}{c.comparisonCue&&<p data-comparison-cue>{c.comparisonCue}</p>}<div className={'recon-layout recon-pair'+(grainDetail?' recon-pair--grain':'')}><Recon image={c.image} marker={c.markers?.[0]} title={grainDetail?'Lower mAs':'Original case radiograph'} detail={grainDetail} evidence={abdomenEvidence?'edge':paEvidence?'pa-removed':rotationEvidence?'pa-rotation':undefined}/><Recon image={c.comparison} marker={c.markers?.[1]} title={c.comparisonTitle} detail={grainDetail} evidence={abdomenEvidence?'strip':paEvidence?'pa-edge':rotationEvidence?'pa-rotation':undefined}/></div>{paEvidence&&<PaBreathingComparison/>}</>}
    {reference&&source&&<figure className="recon-figure"><figcaption><strong>{source.title}</strong><small>Different subject; for anatomy and projection comparison only.</small></figcaption>
      {referenceError?<p role="status">The local reference did not load. Use the source link below.</p>:<img src={'/clinical-reference/'+c.clinical+'.jpg'} alt={source.title} onError={()=>setReferenceError(true)}/>}
      <p><a href={source.sourceUrl} target="_blank" rel="noreferrer">Original by {source.author}</a> · <a href={source.licenceUrl} target="_blank" rel="noreferrer">{source.licence}</a></p>
    </figure>}
  </div>;
}

function CaseReview({c,worked,onNext,onComplete,progress}: {c:ReviewCase;worked:boolean;onNext?:()=>void;onComplete?:(score:number,total:number)=>void;progress?:string}){
  const id=useId();
  const [answers,setAnswers]=useState<Record<number,number>>({}),[checked,setChecked]=useState(false),[ready,setReady]=useState(false),[textMode,setTextMode]=useState(false);
  const feedback=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{if(checked)feedback.current?.focus();},[checked]);
  function submit(){
    if(checked||Object.keys(answers).length!==c.questions.length||(!ready&&!textMode))return;
    setChecked(true);
    onComplete?.(c.questions.filter((q,i)=>answers[i]===q.correct).length,c.questions.length);
  }
  return <section className="platecaann-case" aria-labelledby={id} data-review-case={c.id}>
    {progress&&<small>{progress}</small>}
    <h3 id={id}>{c.title}</h3>
    <p><strong>Referral:</strong> {c.referral}</p>
    <p>{c.record}</p>
    <p className="recon-instruction">Inspect the image first, then submit your answers to open the comparison.</p>
    <div className="recon-layout">
      <div data-review-primary>
        <Recon image={c.image} marker={c.markers?.[0]} title="Case radiograph" onReady={setReady}/>
        <button type="button" aria-expanded={textMode} onClick={()=>setTextMode(t=>!t)}>{textMode?'Hide':'Read'} image description</button>
        {textMode&&<p>{c.visualDescription}</p>}
      </div>
      <div>
        {c.questions.map((q,i)=><fieldset key={q.prompt} disabled={checked}>
          <legend>{q.prompt}</legend>
          {q.options.map((option,j)=><label key={option} className="clinical-answer"><input type="radio" name={id+'-'+i} checked={answers[i]===j} onChange={()=>setAnswers(old=>({...old,[i]:j}))}/><span>{option}</span></label>)}
        </fieldset>)}
        {!checked&&<button type="button" disabled={Object.keys(answers).length!==c.questions.length||(!ready&&!textMode)} onClick={submit}>Submit review</button>}
      </div>
    </div>
    {checked&&<div className="clinical-feedback" data-review-feedback>
      <h4 ref={feedback} tabIndex={-1}>{worked?'Worked reasoning':'Your feedback'}</h4>
      <ol>{c.questions.map((q,i)=><li key={q.prompt}><strong>{answers[i]===q.correct?'Correct':'Not quite'}. Best answer: {q.options[q.correct]}</strong><p>{q.why}</p></li>)}</ol>
      {worked&&<><h4>Full PLATECAANN walkthrough</h4><dl className="platecaann-steps">{REVIEW_STEPS.map((step,i)=><div key={step}><dt><strong>{step}</strong></dt><dd>{WORKED_STEPS[i]}</dd></div>)}</dl></>}
      <Comparison c={c}/>
      {c.criteria&&<p><a href={c.criteria.href} target="_blank" rel="noreferrer">{c.criteria.label}</a></p>}
    </div>}
    <small>Fictional referral; educational image only. <a href="/sources.html">Sources and simulation limits</a>.</small>
    {onNext&&<button type="button" onClick={onNext}>{checked?'Next image case':'Skip to next image case'}</button>}
  </section>;
}

export function PlatecaannPractice({example}:{example:boolean}){
  const [index,setIndex]=useState(0),[firstAttempts,setFirstAttempts]=useState<Record<string,{score:number;total:number}>>({}),[advanced,setAdvanced]=useState(false);
  const title=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{if(advanced) title.current?.focus();},[index,advanced]);
  const current=REVIEW_BANK[index];
  const totals=Object.values(firstAttempts).reduce((a,b)=>({score:a.score+b.score,total:a.total+b.total}),{score:0,total:0});
  if(example) return <CaseReview c={WORKED_REVIEW} worked/>;
  return <div className="platecaann-training">
    <h3 ref={title} tabIndex={-1}>Image knowledge check</h3>
    <CaseReview key={index} c={current} worked={false} progress={`Case ${index+1} of ${REVIEW_BANK.length} · Session score ${totals.score}/${totals.total} (first attempts)`}
      onComplete={(score,total)=>setFirstAttempts(t=>t[current.id]?t:{...t,[current.id]:{score,total}})}
      onNext={()=>{setAdvanced(true);setIndex(i=>(i+1)%REVIEW_BANK.length);}}/>
  </div>;
}
