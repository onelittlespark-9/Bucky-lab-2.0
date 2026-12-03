import {useEffect,useId,useRef,useState} from 'react';
import {REVIEW_BANK,REVIEW_STEPS,WORKED_REVIEW,WORKED_STEPS,type ReviewCase} from '../core/platecaann-practice';
import type {ReviewImage} from '../core/learning-radiograph';

function Recon({image,title,onReady}: {image:ReviewImage;title:string;onReady?: (ready:boolean)=>void}) {
  const canvas=useRef<HTMLCanvasElement>(null);
  const [phase,setPhase]=useState<'loading'|'ready'|'error'>('loading'),[retry,setRetry]=useState(0);
  useEffect(()=>{
    let active=true;
    void import('../core/learning-radiograph').then(m=>m.reconstructReviewImage(image)).then(({width,height,pixels})=>{
      if(!active) return;
      const c=canvas.current,ctx=c?.getContext('2d');
      if(!c || !ctx) throw new Error('Image canvas unavailable');
      c.width=width;c.height=height;
      const frame=ctx.createImageData(width,height);
      frame.data.set(pixels);ctx.putImageData(frame,0,0);
      setPhase('ready');onReady?.(true);
    }).catch(()=>{if(active){setPhase('error');onReady?.(false);}});
    return ()=>{active=false;};
  },[image,retry,onReady]);
  return <figure className="recon-figure" data-recon={image} data-state={phase}>
    <figcaption><strong>{title}</strong><small>Simulated plain-film projection · Bucky Lab anatomy</small></figcaption>
    {phase==='loading'&&<p role="status">Reconstructing X-ray…</p>}
    {phase==='error'&&<p role="alert">The simulator image could not load. <button type="button" onClick={()=>{setPhase('loading');setRetry(r=>r+1);}}>Retry X-ray</button></p>}
    <canvas ref={canvas} hidden={phase!=='ready'} role="img" aria-label={title+', simulated X-ray'}/>
  </figure>;
}

const clinical={
  'elbow-lateral':{title:'Published lateral elbow',author:'Mikael Häggström, MD',source:'X-ray_of_normal_elbow_by_lateral_projection.jpg'},
  'chest-pa-normal':{title:'Published PA chest',author:'Mikael Häggström',source:'Normal_posteroanterior_(PA)_chest_radiograph_(X-ray).jpg'},
};

function Comparison({c}:{c:ReviewCase}){
  const [compare,setCompare]=useState(false),[reference,setReference]=useState(false),[referenceError,setReferenceError]=useState(false);
  const source=clinical[c.clinical];
  return <div className="recon-compare">
    <button type="button" aria-expanded={compare} onClick={()=>setCompare(v=>!v)}>{compare?'Hide':'Show'} simulator comparison</button>
    <button type="button" aria-expanded={reference} onClick={()=>{setReferenceError(false);setReference(v=>!v);}}>{reference?'Hide':'Show'} clinical reference</button>
    {compare&&<div className="recon-layout recon-pair"><Recon image={c.image} title="Original case radiograph"/><Recon image={c.comparison} title={c.comparisonTitle}/></div>}
    {reference&&<figure className="recon-figure"><figcaption><strong>{source.title}</strong><small>Different subject; for anatomy and projection comparison only.</small></figcaption>
      {referenceError?<p role="status">The local reference did not load. Use the source link below.</p>:<img src={'/clinical-reference/'+c.clinical+'.jpg'} alt={source.title} onError={()=>setReferenceError(true)}/>}
      <p><a href={'https://commons.wikimedia.org/wiki/File:'+source.source} target="_blank" rel="noreferrer">Original by {source.author}</a> · CC0 1.0</p>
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
        <Recon image={c.image} title="Case radiograph" onReady={setReady}/>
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
    </div>}
    <small>Fictional referral; educational image only. <a href="/sources.html">Sources and simulation limits</a>.</small>
    {onNext&&<button type="button" onClick={onNext}>{checked?'Next image case':'Skip to next image case'}</button>}
  </section>;
}

export function PlatecaannPractice({example}:{example:boolean}){
  const [index,setIndex]=useState(0),[totals,setTotals]=useState({score:0,total:0}),[advanced,setAdvanced]=useState(false);
  const title=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{if(advanced) title.current?.focus();},[index,advanced]);
  if(example) return <CaseReview c={WORKED_REVIEW} worked/>;
  return <div className="platecaann-training">
    <h3 ref={title} tabIndex={-1}>Image knowledge check</h3>
    <CaseReview key={index} c={REVIEW_BANK[index]} worked={false} progress={`Case ${index+1} of ${REVIEW_BANK.length} · Session score ${totals.score}/${totals.total}`}
      onComplete={(score,total)=>setTotals(t=>({score:t.score+score,total:t.total+total}))}
      onNext={()=>{setAdvanced(true);setIndex(i=>(i+1)%REVIEW_BANK.length);}}/>
  </div>;
}
