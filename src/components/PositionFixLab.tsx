import {useEffect,useRef,useState,type PointerEvent} from 'react';
import {POSITION_FIX_CASES,FIX_LIMITS,axialDirection,caseAdjustment,clampAdjustment,fixPosition,type Adjustment,type FixCoverage,type FixPoint} from '../core/position-fix';
import './PositionFixLab.css';

type Frame={sequence:number;id:string;width:number;height:number;points:FixPoint[];coverage?:FixCoverage[];pixels:Uint8ClampedArray};
type Output=Frame|{sequence:number;id:string;error:string};
type Key=keyof Adjustment;
const OFF_AXIS:Record<Key,string>={rotation:'limb rotation',angle:'tube angle',across:'side-to-side centring',axial:'along-limb centring'};

export default function PositionFixLab({onPractise}:{onPractise:(id:string)=>void}){
 const [id,setId]=useState(POSITION_FIX_CASES[0].id),exercise=POSITION_FIX_CASES.find(c=>c.id===id)!;
 const [movement,setMovement]=useState(()=>caseAdjustment(exercise)),[reveal,setReveal]=useState(false);
 const [answer,setAnswer]=useState(''),[status,setStatus]=useState('Preparing simulated X-ray…'),[error,setError]=useState('');
 const [image,setImage]=useState<Frame>(),[reference,setReference]=useState<Frame>();
 const worker=useRef<Worker|undefined>(undefined),current=useRef(0),comparison=useRef(0),serial=useRef(0);
 const drag=useRef<{x:number;y:number;across:number;axial:number;width:number;height:number}|null>(null);
 const p=fixPosition(exercise),wrist=p.region==='Wrist',axialSign=axialDirection(p.region);
 useEffect(()=>{
  const w=new Worker(new URL('../workers/position-fix.worker.ts',import.meta.url),{type:'module'});
  worker.current=w;
  w.onmessage=({data}:{data:Output})=>{
   if(data.sequence!==current.current&&data.sequence!==comparison.current)return;
   if('error' in data){setError('The simulated image could not load. Try loading it again.');setStatus('');return;}
   if(data.sequence===current.current){setImage(data);setStatus('');}
   if(data.sequence===comparison.current)setReference(data);
  };
  w.onerror=()=>{setError('The simulator could not start. Reopen Position Fix to retry.');setStatus('');};
  return()=>{w.terminate();worker.current=undefined;};
 },[]);
 useEffect(()=>{
  const seq=++serial.current;current.current=seq;
  const timer=setTimeout(()=>worker.current?.postMessage({sequence:seq,id,movement}),100);
  return()=>clearTimeout(timer);
 },[id,movement]);
 useEffect(()=>{
  if(!reveal)return;
  const seq=++serial.current;comparison.current=seq;
  worker.current?.postMessage({sequence:seq,id,movement:caseAdjustment(exercise,true)});
  return()=>{comparison.current=0;};
 },[id,exercise,reveal]);
 function choose(next:string){
  const c=POSITION_FIX_CASES.find(x=>x.id===next);if(!c)return;
  ++serial.current;current.current=serial.current;comparison.current=0;
  setId(c.id);setMovement(caseAdjustment(c));setImage(undefined);setReference(undefined);
  setAnswer('');setReveal(false);setError('');setStatus('Preparing simulated X-ray…');
 }
 function adjust(k:Key,v:number){
  setMovement(s=>({...s,[k]:clampAdjustment(k,v)}));setAnswer('');setStatus('Recalculating X-ray…');
 }
 function startDrag(e:PointerEvent<HTMLCanvasElement>){
  if(!image||e.button!==0)return;
  const b=e.currentTarget.getBoundingClientRect();
  drag.current={x:e.clientX,y:e.clientY,across:movement.across,axial:movement.axial,width:b.width,height:b.height};
  e.currentTarget.setPointerCapture(e.pointerId);
 }
 function moveDrag(e:PointerEvent<HTMLCanvasElement>){
  const d=drag.current;if(!d||!image||!e.currentTarget.hasPointerCapture(e.pointerId))return;
  const across=clampAdjustment('across',d.across+(e.clientX-d.x)*image.width/d.width);
  const axial=clampAdjustment('axial',d.axial-(e.clientY-d.y)*image.height/d.height*axialSign);
  setMovement(m=>({...m,across,axial}));setAnswer('');setStatus('Recalculating X-ray…');
 }
 function check(){
  const target=caseAdjustment(exercise,true),key=exercise.control,tolerance=key==='rotation'||key==='angle'?4:9;
  const other=(Object.keys(target) as Key[]).find(k=>k!==key&&Math.abs(movement[k]-target[k])>(k==='rotation'||k==='angle'?5:12));
  const clipped=image?.coverage?.filter(c=>c.outsideMm>0.001).map(c=>c.label);
  if(exercise.id==='ankle-lateral-heel'&&!other&&clipped?.length){
   setAnswer('Not yet near this model’s worked setup. Still cut off: '+clipped.join(' and ')+'. Move the leg towards the top of the image and recheck.');
   return;
  }
  setAnswer(other?'Compare the original error with the effect of moving '+OFF_AXIS[other]+'. One adjustment can introduce a second error.':
   Math.abs(movement[key]-target[key])<=tolerance?'Close to this model’s worked setup. Check the landmarks in both images before deciding whether you would repeat.':
   'Not yet near this model’s worked setup. Follow the named landmarks and try a small change in '+OFF_AXIS[key]+'.');
 }
 const display=(key:Key)=>{
  const n=movement[key],a=Math.abs(n);
  if(key==='rotation')return n===0?'0° relative to preset':a+'° '+(n>0?'medial turn':'lateral turn')+' from preset';
  if(key==='angle')return n===0?'0°':a+'° '+(n>0?'towards top':'towards bottom');
  if(key==='across')return n===0?'0 mm':a+' mm detector '+(n>0?'right':'left');
  return n===0?'0 mm':a+' mm '+(wrist?(n>0?'proximal':'distal'):(n>0?'cranial':'caudal'));
 };
 const controls:{key:Key;label:string;down:string;up:string;step:number}[]=[
  {key:'rotation',label:'Medial / lateral rotation',down:'Turn laterally',up:'Turn medially',step:2},
  {key:'across',label:'Side-to-side centring',down:'Move anatomy left',up:'Move anatomy right',step:5},
  {key:'axial',label:wrist?'Proximal / distal movement':'Cranial / caudal movement',down:wrist?'Move distally':'Move caudally',up:wrist?'Move proximally':'Move cranially',step:5},
  {key:'angle',label:'Tube angle (top / bottom)',down:'Angle towards detector bottom',up:'Angle towards detector top',step:2},
 ];
 return <section className="position-fix" aria-label="Position Fix exercises">
  <label>Choose a positioning problem<select value={id} onChange={e=>choose(e.target.value)}>
   {POSITION_FIX_CASES.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
  </select></label>
  <p><strong>What went wrong?</strong> {exercise.problem}</p>
  <p><strong>What to look for:</strong> {exercise.watch}</p>
  <div className="position-fix-layout">
   <div>
    <FixFrame frame={image} showPoints={reveal} label="Your live simulated X-ray" pointer={{onPointerDown:startDrag,onPointerMove:moveDrag,onPointerUp:()=>{drag.current=null;},onPointerCancel:()=>{drag.current=null;},onLostPointerCapture:()=>{drag.current=null;}}}/>
    <p className="subtle">Drag on the X-ray to move the anatomy. Use the controls to make the same changes with touch or a keyboard. The field stays fixed.</p>
    {reveal&&exercise.id==='ankle-lateral-heel'&&<AnkleCoverage frame={status?undefined:image} testId="position-fix-ankle-live-coverage"/>}
    {reveal&&exercise.id==='wrist-centring'&&<p data-testid="position-fix-centring-distance">Midcarpal dot to field cross: <strong>{status?'updating…':centringDistance(image)}</strong> now; <strong>{centringDistance(reference)}</strong> worked.</p>}
    <p className="position-fix-status" aria-live="polite">{status}</p>
    {error&&<><p role="alert">{error}</p><button type="button" onClick={()=>{setError('');setStatus('Preparing simulated X-ray…');setMovement(v=>({...v}));}}>Retry image</button></>}
   </div>
   <div className="position-fix-controls">
    {controls.map(({key,label,down,up,step})=><div key={key} className="position-fix-control">
     <label htmlFor={'fix-'+key}>{label}</label><output htmlFor={'fix-'+key}>{display(key)}</output>
     <input id={'fix-'+key} type="range" min={-FIX_LIMITS[key]} max={FIX_LIMITS[key]} value={movement[key]} onChange={e=>adjust(key,+e.target.value)}/>
     <div><button type="button" onClick={()=>adjust(key,movement[key]-step)}>{down}</button><button type="button" onClick={()=>adjust(key,movement[key]+step)}>{up}</button></div>
    </div>)}
   </div>
  </div>
  <p className="subtle">Medial/lateral rotation turns the whole left limb relative to the selected view. Left/right centring is along the detector. In a side-on view that is not the same as moving anatomically medially/laterally.</p>
  <div className="learning-actions">
   <button type="button" onClick={()=>{setMovement(caseAdjustment(exercise));setAnswer('');setStatus('Recalculating X-ray…');}} >Reset error</button>
   <button type="button" disabled={!image||!!status} onClick={check}>Check my correction</button>
   <button type="button" aria-expanded={reveal} onClick={()=>setReveal(v=>!v)}>{reveal?'Hide worked correction':'Show worked correction'}</button>
  </div>
  {answer&&<p role="status" className="position-fix-feedback">{answer}</p>}
  {reveal&&<section aria-label="Worked correction" className="position-fix-solution">
   <div><h2>How to correct it</h2><p>{exercise.steps}</p>
   {exercise.id==='wrist-centring'&&<p>The blue dot estimates the midcarpal region between the lunate and capitate. The white cross is the centre of the exposure field. Drag the whole wrist towards it without changing the rotation.</p>}
   {exercise.id==='ankle-lateral-heel'&&<><p>The dots locate the model’s heel and fifth-metatarsal base. The readout compares their projected edges with the fixed exposure field. These two checks alone do not establish a satisfactory lateral ankle X-ray.</p><AnkleCoverage frame={reference} testId="position-fix-ankle-worked-coverage"/></>}
   {exercise.exam==='knee-lateral'&&<p>The two dots mark the sampled edges of the model’s femoral condyles. Compare their sideways or vertical separation.</p>}
   <p><a href={exercise.source} target="_blank" rel="noopener noreferrer">Read the positioning evidence</a></p>
   <button type="button" onClick={()=>{setMovement(caseAdjustment(exercise,true));setStatus('Recalculating X-ray…');setAnswer('');}}>Try the worked setup</button></div>
   <FixFrame frame={reference} showPoints label="Worked simulated X-ray"/>
  </section>}
  <p className="subtle">Educational simulations, not clinical reference X-rays. The worked setup is specific to this model; appearance and positioning requirements vary. This activity does not count as manual exam practice.</p>
  <button type="button" onClick={()=>onPractise(exercise.exam)}>Practise this examination in Radiography</button>
 </section>;
}
function AnkleCoverage({frame,testId}:{frame?:Frame;testId:string}){
 if(!frame)return <p data-testid={testId}>Checking model coverage…</p>;
 if(!frame.coverage?.length)return <p data-testid={testId}>Model coverage unavailable.</p>;
 return <ul data-testid={testId} aria-label="Two projected bone checks">
  {frame.coverage.map(({label,outsideMm})=><li key={label}>{label}: {outsideMm<=0.001?'within field':`${Math.max(1,Math.round(outsideMm))} mm beyond field`}</li>)}
 </ul>;
}
function centringDistance(frame?:Frame){
 const [point,target]=frame?.points??[];
 if(!frame||!point||target?.kind!=='target')return 'not available';
 return Math.round(Math.hypot((point.x-target.x)*frame.width,(point.y-target.y)*frame.height))+' mm';
}
function FixFrame({frame,label,pointer,showPoints}:{frame?:Frame;label:string;showPoints?:boolean;pointer?:React.ComponentProps<'canvas'>}){
 const el=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const canvas=el.current,ctx=canvas?.getContext('2d');if(!canvas||!ctx||!frame)return;
  canvas.width=frame.width;canvas.height=frame.height;
  const image=ctx.createImageData(frame.width,frame.height);image.data.set(frame.pixels);ctx.putImageData(image,0,0);
 },[frame]);
 return <figure className="position-fix-image"><figcaption>{label}</figcaption>
  <div className="position-fix-canvas-wrap"><canvas {...pointer} ref={el} width={180} height={240} data-testid={pointer?'position-fix-live':'position-fix-worked'} data-render={frame?.sequence??0} aria-label={label} className={pointer?'position-fix-draggable':''}/>
  {showPoints&&frame?.points.map((p,i)=>p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1&&<span key={i} data-testid="position-fix-landmark" className={'position-fix-landmark '+(p.kind==='target'?'marker-target':'marker-'+i)} aria-label={p.label} style={{left:p.x*100+'%',top:p.y*100+'%'}}/>)}
  </div></figure>;
}
