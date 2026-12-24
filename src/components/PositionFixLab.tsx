import {useEffect,useRef,useState,type PointerEvent} from 'react';
import {POSITION_FIX_CASES,FIX_LIMITS,axialDirection,caseAdjustment,clampAdjustment,fixPosition,type Adjustment,type AnkleOverlap,type FixCoverage,type FixPoint} from '../core/position-fix';
import './PositionFixLab.css';

type Frame={sequence:number;id:string;width:number;height:number;points:FixPoint[];tableSupportMm:number;coverage?:FixCoverage[];ankleOverlap?:AnkleOverlap;pixels:Uint8ClampedArray};
type Output=Frame|{sequence:number;id:string;error:string};
type Key=keyof Adjustment;
type GapAxis='horizontal'|'vertical';
type DragMode='move'|'rotate'|'tilt';
const DRAG_MODES=[{id:'move',label:'Move anatomy',hint:'Drag up, down, left or right to translate the anatomy.',icon:'✥'},{id:'rotate',label:'Rotate anatomy',hint:'Drag horizontally: left turns laterally; right turns medially.',icon:'↔'},{id:'tilt',label:'Tilt the beam',hint:'Drag upwards or downwards to change the tube angle.',icon:'↕'}] as const;
const OFF_AXIS:Record<Key,string>={rotation:'limb rotation',angle:'tube angle',across:'side-to-side centring',axial:'along-limb centring'};

export default function PositionFixLab({onPractise}:{onPractise:(id:string)=>void}){
 const [id,setId]=useState(POSITION_FIX_CASES[0].id),exercise=POSITION_FIX_CASES.find(c=>c.id===id)!;
 const [movement,setMovement]=useState(()=>caseAdjustment(exercise)),[reveal,setReveal]=useState(false);
 const [answer,setAnswer]=useState(''),[status,setStatus]=useState('Preparing simulated X-ray…'),[error,setError]=useState('');
 const [image,setImage]=useState<Frame>(),[reference,setReference]=useState<Frame>(),[original,setOriginal]=useState<Frame>();
 const [dragMode,setDragMode]=useState<DragMode>('move'),[showOriginal,setShowOriginal]=useState(false),[originalError,setOriginalError]=useState(false);
 const worker=useRef<Worker|undefined>(undefined),current=useRef(0),comparison=useRef(0),originalRequest=useRef(0),serial=useRef(0);
 const drag=useRef<{pointerId:number;x:number;y:number;start:Adjustment;last:Adjustment;width:number;height:number;mode:DragMode}|null>(null);
 const p=fixPosition(exercise),wrist=p.region==='Wrist',axialSign=axialDirection(p.region);
 const isFootAngle=exercise.id==='foot-dp-angle';
 const isAnkleRotation=exercise.id==='ankle-rotation',isWristRotation=exercise.id==='wrist-rotation';
 const gapAxis:GapAxis|undefined=exercise.id==='knee-angle'?'vertical':exercise.id==='knee-rotation'?'horizontal':undefined;
 useEffect(()=>{
  const w=new Worker(new URL('../workers/position-fix.worker.ts',import.meta.url),{type:'module'});
  worker.current=w;
  w.onmessage=({data}:{data:Output})=>{
   if(data.sequence===originalRequest.current){
    if('error' in data)setOriginalError(true);else setOriginal(data);
    return;
   }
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
  ++serial.current;current.current=serial.current;comparison.current=0;originalRequest.current=0;drag.current=null;
  setOriginal(undefined);setShowOriginal(false);setOriginalError(false);setDragMode('move');
  setId(c.id);setMovement(caseAdjustment(c));setImage(undefined);setReference(undefined);
  setAnswer('');setReveal(false);setError('');setStatus('Preparing simulated X-ray…');
 }
 function requestMovement(next:Adjustment,message='Recalculating X-ray…'){
  // Stop any older frame being delivered between this action and the effect.
  current.current=0;
  setShowOriginal(false);setMovement(next);setAnswer('');setError('');setStatus(message);
 }
 function adjust(k:Key,v:number){
  requestMovement({...movement,[k]:clampAdjustment(k,v)});
 }
 function compareOriginal(){
  setShowOriginal(true);drag.current=null;
  if(original)return;
  setOriginalError(false);
  const seq=++serial.current;originalRequest.current=seq;
  worker.current?.postMessage({sequence:seq,id,movement:caseAdjustment(exercise)});
 }
 function selectDragMode(mode:DragMode){
  drag.current=null;setShowOriginal(false);setDragMode(mode);
 }
 function startDrag(e:PointerEvent<HTMLCanvasElement>){
  if(!image||showOriginal||e.button!==0||!e.isPrimary||drag.current)return;
  const b=e.currentTarget.getBoundingClientRect();
  drag.current={pointerId:e.pointerId,x:e.clientX,y:e.clientY,start:movement,last:movement,width:b.width,height:b.height,mode:dragMode};
  e.currentTarget.setPointerCapture(e.pointerId);
 }
 function moveDrag(e:PointerEvent<HTMLCanvasElement>){
  const d=drag.current;if(!d||!image||d.pointerId!==e.pointerId||!e.currentTarget.hasPointerCapture(e.pointerId))return;
  const dx=(e.clientX-d.x)/d.width,dy=(e.clientY-d.y)/d.height;
  const next={...d.start};
  if(d.mode==='rotate')next.rotation=clampAdjustment('rotation',d.start.rotation+dx*70);
  else if(d.mode==='tilt')next.angle=clampAdjustment('angle',d.start.angle-dy*48);
  else{
   next.across=clampAdjustment('across',d.start.across+dx*image.width);
   next.axial=clampAdjustment('axial',d.start.axial-dy*image.height*axialSign);
  }
  if((Object.keys(next) as Key[]).every(k=>next[k]===d.last[k]))return;
  d.last=next;requestMovement(next);
 }
 function endDrag(e:PointerEvent<HTMLCanvasElement>){
  if(drag.current?.pointerId===e.pointerId)drag.current=null;
 }
 function check(){
  const target=caseAdjustment(exercise,true),key=exercise.control,tolerance=key==='rotation'||key==='angle'?4:9;
  const other=(Object.keys(target) as Key[]).find(k=>k!==key&&Math.abs(movement[k]-target[k])>(k==='rotation'||k==='angle'?5:12));
  if(exercise.id==='knee-centring'&&!other){
   const gap=centringOffset(image);
   if(!gap)return setAnswer('The joint marker is unavailable for this image. Try reloading the exercise.');
   if(Math.hypot(gap.x,gap.y)<=9)return setAnswer('Close to this model’s worked setup. Check that the necessary anatomy is still included.');
   return setAnswer('Not yet near this model’s worked setup. The joint is '+(Math.abs(gap.y)>Math.abs(gap.x)?(gap.y>0?'below':'above'):(gap.x>0?'right of':'left of'))+' the field centre. Move the anatomy towards the centre rather than changing its rotation.');
  }
  if(isFootAngle&&(other||movement.angle>0)){
   setAnswer(other?'Not yet near this model’s worked setup. Reset the foot and change only the direction of the beam.':'Not yet near this model’s worked setup. Compare the midfoot after angling the beam in the opposite direction.');return;
  }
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
  if(key==='angle')return n===0?'0°':a+'° '+(isFootAngle?(n>0?'towards toes':'towards heel'):(n>0?'towards top':'towards bottom'));
  if(key==='across')return n===0?'0 mm':a+' mm detector '+(n>0?'right':'left');
  return n===0?'0 mm':a+' mm '+(wrist?(n>0?'proximal':'distal'):isFootAngle?(n>0?'towards toes':'towards heel'):(n>0?'cranial':'caudal'));
 };
 const controls:{key:Key;label:string;down:string;up:string;step:number}[]=[
  {key:'rotation',label:'Medial / lateral rotation',down:'Turn laterally',up:'Turn medially',step:2},
  {key:'across',label:'Side-to-side centring',down:'Move anatomy left',up:'Move anatomy right',step:5},
  {key:'axial',label:wrist?'Proximal / distal movement':isFootAngle?'Toes / heel movement':'Cranial / caudal movement',down:wrist?'Move distally':isFootAngle?'Move foot towards heel':'Move caudally',up:wrist?'Move proximally':isFootAngle?'Move foot towards toes':'Move cranially',step:5},
  {key:'angle',label:isFootAngle?'Tube angle (toes / heel)':'Tube angle (top / bottom)',down:isFootAngle?'Angle towards heel':'Angle towards detector bottom',up:isFootAngle?'Angle towards toes':'Angle towards detector top',step:2},
 ];
 return <section className="position-fix" aria-label="Position Fix exercises">
  <label>Choose a positioning problem<select value={id} onChange={e=>choose(e.target.value)}>
   {POSITION_FIX_CASES.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
  </select></label>
  <p><strong>What went wrong?</strong> {exercise.problem}</p>
  <p><strong>What to look for:</strong> {exercise.watch}</p>
  <div className="position-fix-layout">
   <div>
    <div className="position-fix-drag-modes" role="group" aria-label="Choose movement">
     {DRAG_MODES.map(mode=><button type="button" key={mode.id} data-testid={'position-fix-mode-'+mode.id} aria-pressed={dragMode===mode.id} onClick={()=>selectDragMode(mode.id)}><span aria-hidden="true">{mode.icon}</span>{mode.label}</button>)}
    </div>
    <p className="position-fix-mode-hint">{DRAG_MODES.find(mode=>mode.id===dragMode)!.hint}</p>
    <div className="position-fix-compare" role="group" aria-label="Compare the starting and current images">
     <button type="button" aria-pressed={!showOriginal} data-testid="position-fix-current-view" onClick={()=>setShowOriginal(false)}>Current image</button>
     <button type="button" aria-pressed={showOriginal} data-testid="position-fix-original-view" onClick={compareOriginal}>Original error</button>
    </div>
    <FixFrame frame={showOriginal?original:image} showPoints={!showOriginal&&reveal&&(!(isWristRotation||isFootAngle)||(!status&&!error))} showAnkle={!showOriginal&&reveal&&!status&&!error&&isAnkleRotation} gapAxis={!showOriginal&&reveal?gapAxis:undefined} label={showOriginal?'Original simulated X-ray':'Your live simulated X-ray'} pointer={{onPointerDown:startDrag,onPointerMove:moveDrag,onPointerUp:endDrag,onPointerCancel:endDrag,onLostPointerCapture:endDrag,'aria-description':showOriginal?'Original image, read-only':DRAG_MODES.find(mode=>mode.id===dragMode)!.hint}} dragMode={showOriginal?undefined:dragMode}/>
    {showOriginal&&(!original&&(originalError?<p role="alert">Original image unavailable. Select Original error to retry.</p>:<p role="status">Preparing original X-ray…</p>))}
    <p className="subtle">The field stays fixed. Each movement reprojects the same anatomy rather than shifting or rotating the X-ray picture.</p>
    {!showOriginal&&reveal&&gapAxis&&<p data-testid="position-fix-knee-gap">{gapAxis==='horizontal'?'Side-to-side condyle gap':'Vertical condyle gap'}: <strong>{status?'updating…':error?'not available':markerGap(image,gapAxis)}</strong> now; <strong>{markerGap(reference,gapAxis)}</strong> worked.</p>}
    {!showOriginal&&reveal&&exercise.id==='ankle-centring'&&<p data-testid="position-fix-ankle-offset">Talar dot, side to side from the field cross: <strong>{status?'updating…':ankleOffset(image)}</strong> now; <strong>{ankleOffset(reference)}</strong> worked.</p>}
    {!showOriginal&&reveal&&(exercise.id==='wrist-centring'||exercise.id==='knee-centring')&&<p data-testid="position-fix-centring-distance">{exercise.id==='wrist-centring'?'Midcarpal':'Knee joint'} dot to field cross: <strong>{status?'updating…':centringDistance(image)}</strong> now; <strong>{centringDistance(reference)}</strong> worked.</p>}
    {!showOriginal&&reveal&&exercise.id==='ankle-lateral-heel'&&<AnkleCoverage frame={status?undefined:image} testId="position-fix-ankle-live-coverage"/>}
    {!showOriginal&&reveal&&isWristRotation&&<p data-testid="position-fix-wrist-rotation">Side-to-side distance between the distal bone markers: <strong>{status?'updating…':error?'not available':markerGap(image,'horizontal')}</strong> now; <strong>{markerGap(reference,'horizontal')}</strong> worked.</p>}
    {!showOriginal&&reveal&&isAnkleRotation&&<p data-testid="position-fix-ankle-overlap">Sampled tibia–fibula overlap: <strong>{status?'updating…':error?'not available':ankleOverlapLabel(image)}</strong> now; <strong>{ankleOverlapLabel(reference)}</strong> worked.</p>}
    <p className="position-fix-status" aria-live="polite">{status}</p>
    {error&&<><p role="alert">{error}</p><button type="button" onClick={()=>requestMovement({...movement},'Preparing simulated X-ray…')}>Retry image</button></>}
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
   <button type="button" onClick={()=>requestMovement(caseAdjustment(exercise))} >Reset error</button>
   <button type="button" disabled={showOriginal||!image||!!status||!!error} onClick={check}>Check my correction</button>
   <button type="button" aria-expanded={reveal} onClick={()=>setReveal(v=>!v)}>{reveal?'Hide worked correction':'Show worked correction'}</button>
  </div>
  {answer&&<p role="status" className="position-fix-feedback">{answer}</p>}
  {reveal&&<section aria-label="Worked correction" className="position-fix-solution">
   <div><h2>How to correct it</h2><p>{exercise.steps}</p>
   {isWristRotation&&<p>The two dots mark the centres of the model’s radius and ulna outlines at one level near the wrist. Compare the distance as you turn the whole forearm and hand. The dots don’t mark the joint space or prove a true lateral. Check the carpal outlines as well.</p>}
   {exercise.id==='wrist-centring'&&<p>The blue dot estimates the midcarpal region between the lunate and capitate. The white cross is the centre of the exposure field. Drag the whole wrist towards it without changing the rotation.</p>}
   {isFootAngle&&<p>The dot tracks the model’s third metatarsal base. Try dragging the foot until the dot is at the same height in both images, without changing the beam. Then reset and try the beam angle instead. Matching the dot alone does not match the bone outlines.</p>}
   {isAnkleRotation&&<p>The amber bar shows where the tibia and fibula overlap at one sampled level above the talus. Try turning the whole limb medially, then back, and compare the two images. Check the joint space around the talus as well. The bar isn’t a clinical measurement or a repeat threshold.</p>}
   {gapAxis&&<p>The two dots mark the sampled edges of the model’s femoral condyles. The dashed lines compare their {gapAxis==='horizontal'?'side-to-side positions, not their heights':'heights, not their side-to-side positions'}. The gap is measured on the simulated detector, not on the patient, and isn’t a clinical repeat threshold.</p>}
   {exercise.id==='ankle-centring'&&<p>The blue dot marks the centre of the model talus’s projected outline bounds, and the white cross marks the field centre. Compare their sideways separation. Move the whole leg, leaving rotation and tube angle unchanged. This is not a measurement of the joint space or a clinical centring target.</p>}
   {exercise.id==='knee-centring'&&<p>The blue dot is the model’s knee joint estimate. The white cross is the centre of the exposed field. Moving the limb changes where the joint lands; rotating the limb or angling the tube changes the projection instead.</p>}
   {exercise.id==='ankle-lateral-heel'&&<><p>The dots locate the model’s heel and fifth-metatarsal base. The readout compares their projected edges with the fixed exposure field. These two checks alone do not establish a satisfactory lateral ankle X-ray.</p><AnkleCoverage frame={reference} testId="position-fix-ankle-worked-coverage"/></>}
   <p><a href={exercise.source} target="_blank" rel="noopener noreferrer">Read the positioning evidence</a></p>
   <button type="button" onClick={()=>requestMovement(caseAdjustment(exercise,true))}>Try the worked setup</button></div>
   <FixFrame frame={reference} showPoints showAnkle={isAnkleRotation} gapAxis={gapAxis} label="Worked simulated X-ray"/>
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
function ankleOffset(frame?:Frame){
 const [point,target]=frame?.points??[];
 if(!frame||!point||target?.kind!=='target')return 'not available';
 const mm=Math.round((point.x-target.x)*frame.width);
 return mm===0?'0 mm sideways':Math.abs(mm)+' mm to the '+(mm<0?'left':'right');
}
function centringOffset(frame?:Frame){
 const [point,target]=frame?.points??[];
 if(!frame||!point||target?.kind!=='target')return null;
 return {x:(point.x-target.x)*frame.width,y:(point.y-target.y)*frame.height};
}
function centringDistance(frame?:Frame){
 const d=centringOffset(frame);
 return d?Math.round(Math.hypot(d.x,d.y))+' mm':'not available';
}
function markerPair(frame?:Frame){
 const [a,b]=frame?.points??[];
 return a&&b&&[a,b].every(p=>p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1)?[a,b] as const:undefined;
}
function markerGap(frame:Frame|undefined,axis:GapAxis){
 const pair=markerPair(frame);
 if(!frame||!pair)return 'not available';
 const [a,b]=pair;
 return (axis==='horizontal'?Math.abs(a.x-b.x)*frame.width:Math.abs(a.y-b.y)*frame.height).toFixed(1)+' mm';
}
function CondyleGuides({frame,axis}:{frame?:Frame;axis:GapAxis}){
 const pair=markerPair(frame);if(!pair)return null;
 const [a,b]=pair,horizontal=axis==='horizontal',guideLength=.055;
 return <svg className="position-fix-gap-guides" data-testid="position-fix-gap-guides" data-axis={axis}
  aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
  {pair.map(({x,y},i)=><line key={i}
   x1={100*(horizontal?x:Math.max(0,Math.min(a.x,b.x)-guideLength))}
   x2={100*(horizontal?x:Math.min(1,Math.max(a.x,b.x)+guideLength))}
   y1={100*(horizontal?Math.max(0,Math.min(a.y,b.y)-guideLength):y)}
   y2={100*(horizontal?Math.min(1,Math.max(a.y,b.y)+guideLength):y)}
   vectorEffect="non-scaling-stroke"/>)}
 </svg>;
}
function ankleOverlapLabel(frame?:Frame){
 return frame?.ankleOverlap?frame.ankleOverlap.mm.toFixed(1)+' mm':'not in view';
}
function FixFrame({frame,label,pointer,showPoints,gapAxis,showAnkle,dragMode}:{frame?:Frame;label:string;showPoints?:boolean;showAnkle?:boolean;gapAxis?:GapAxis;pointer?:React.ComponentProps<'canvas'>;dragMode?:DragMode}){
 const el=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const canvas=el.current,ctx=canvas?.getContext('2d');if(!canvas||!ctx)return;
  if(!frame){ctx.clearRect(0,0,canvas.width,canvas.height);return;}
  canvas.width=frame.width;canvas.height=frame.height;
  const image=ctx.createImageData(frame.width,frame.height);image.data.set(frame.pixels);ctx.putImageData(image,0,0);
 },[frame]);
 return <figure className="position-fix-image"><figcaption>{label}</figcaption>
  <div className="position-fix-canvas-wrap"><canvas {...pointer} ref={el} width={180} height={240} data-testid={pointer?'position-fix-live':'position-fix-worked'} data-render={frame?.sequence??0} data-table-support-mm={frame?.tableSupportMm.toFixed(3)} aria-label={label} className={dragMode?'position-fix-draggable position-fix-drag-'+dragMode:''}/>
  {gapAxis&&<CondyleGuides frame={frame} axis={gapAxis}/>}
  {showAnkle&&frame?.ankleOverlap&&frame.ankleOverlap.mm>0&&
   <svg className="position-fix-gap-guides position-fix-ankle-guide" data-testid="position-fix-ankle-guide" aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
    <line x1={100*frame.ankleOverlap.left} x2={100*frame.ankleOverlap.right} y1={100*frame.ankleOverlap.y} y2={100*frame.ankleOverlap.y} vectorEffect="non-scaling-stroke"/>
   </svg>}
  {showPoints&&frame?.points.map((p,i)=>p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1&&<span key={i} data-testid="position-fix-landmark" className={'position-fix-landmark '+(p.kind==='target'?'marker-target':'marker-'+i)} aria-label={p.label} style={{left:p.x*100+'%',top:p.y*100+'%'}}/>)}
  </div></figure>;
}
