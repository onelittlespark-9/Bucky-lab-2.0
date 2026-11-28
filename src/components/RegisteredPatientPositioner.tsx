import React,{useEffect,useMemo,useRef,useState} from 'react';
import type {PatientVolume} from '../core/volume';
import type {RadiographicPosition} from '../core/radiographic-positions';
import type {CollimatorEdges,ProjectionOptions} from '../core/drr';
import {volumeRoomAnatomy} from '../core/room-anatomy';
import {RegionalXrayRoom} from './RegionalXrayRoom';
import {renderRoomSurface} from '../core/room-surface-projection';
import {detectorGeometry} from '../core/drr';
import type {TeachingVolume} from '../core/teaching-volume';
import {detectorField,regionalDetectorCm,positioningViewport,type WorkspaceField} from '../core/detector-workspace';

type Props={volume:PatientVolume|null;posedVolume:TeachingVolume|null;position:RadiographicPosition;options:ProjectionOptions|null;
 rotation:number;patientX:number;patientY:number;beamX:number;beamY:number;edges:CollimatorEdges;
 onAngle:(v:number)=>void;onSid:(v:number)=>void;onRotation:(v:number)=>void;onPatient:(x:number,y:number)=>void;
 onField:(edges:CollimatorEdges,x:number,y:number)=>void};
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const centre=(f:WorkspaceField)=>[f.x+f.width/2,f.y+f.height/2] as const;
export function RegisteredPatientPositioner({volume,posedVolume,position,options,rotation,patientX,patientY,beamX,beamY,edges,onAngle,onSid,onRotation,onPatient,onField}:Props){
 const canvas=useRef<HTMLCanvasElement>(null),frame=useRef<HTMLDivElement>(null);
 const drag=useRef<{mode:'move'|'resize';x:number;y:number;field:WorkspaceField}|null>(null);
 const [error,setError]=useState('');
 const f=detectorField(position,edges,beamX,beamY);
 const presetDetector=regionalDetectorCm(position),dw=options?.detectorWidthCm??presetDetector[0],dh=options?.detectorHeightCm??presetDetector[1];
 const viewport=positioningViewport(position,dh*10),visibleField=viewport.toViewport(f);
 // Light-field movement does not change the patient surface or detector centre.
 const geometryKey=JSON.stringify(options?{...options,collimation:undefined,kVp:undefined,mAs:undefined}:null);
 const current=useRef(options);current.current=options;
 const anatomy=useMemo(()=>{const o=current.current;if(!posedVolume||!o)return null;return volumeRoomAnatomy(posedVolume,o);},[posedVolume,geometryKey]);
 useEffect(()=>{
  const c=canvas.current,o=current.current;if(!c)return;
  const ctx=c.getContext('2d');if(!ctx)return;
  ctx.clearRect(0,0,c.width,c.height);setError('');
  if(!posedVolume||!o)return;
  const job=requestAnimationFrame(()=>{
   try{
    if(!anatomy)throw Error('Registered exterior unavailable');
    const geometry=detectorGeometry(posedVolume,o);
    const result=renderRoomSurface(anatomy,{sidMm:geometry.sidMm,sourceDistanceMm:geometry.sidMm-geometry.depthMm/2,detectorWidthMm:dw*10,detectorHeightMm:dh*10,tubeAngleDeg:o.tubeAngleDeg??0,beam:position.beam,field:f},viewport.scale,viewport.offsetYmm);
    c.width=result.width;c.height=result.height;
    const image=ctx.createImageData(result.width,result.height);image.data.set(result.data);ctx.putImageData(image,0,0);
    c.dataset.anatomyPixels=String(result.visible);
   }catch(e){setError(String(e));}
  });return()=>cancelAnimationFrame(job);
 },[posedVolume,geometryKey,anatomy,viewport.scale,viewport.offsetYmm]);
 function setRect(rect:WorkspaceField){
  const p=position.startingField,pw=Math.max(1,100-p.left-p.right),ph=Math.max(1,100-p.top-p.bottom);
  const [cx,cy]=centre(rect),w=clamp(rect.width,6,100)*pw/100,h=clamp(rect.height,6,100)*ph/100;
  onField({left:(100-w)/2,right:(100-w)/2,top:(100-h)/2,bottom:(100-h)/2},
   clamp(cx,-15,115)*pw/100+p.left+p.centreX-50,clamp(cy,-15,115)*ph/100+p.top+p.centreY-50);
 }
 function start(e:React.PointerEvent,mode:'move'|'resize'){e.preventDefault();e.stopPropagation();e.currentTarget.setPointerCapture(e.pointerId);drag.current={mode,x:e.clientX,y:e.clientY,field:f};}
 function move(e:React.PointerEvent){
  const d=drag.current,r=frame.current?.getBoundingClientRect();if(!d||!r)return;
  const dx=(e.clientX-d.x)*100/r.width*viewport.scale,dy=(e.clientY-d.y)*100/r.height*viewport.scale;
  if(d.mode==='move'){setRect({...d.field,x:d.field.x+dx,y:d.field.y+dy});return;}
  const [cx,cy]=centre(d.field),w=clamp(d.field.width+2*dx,6,100),h=clamp(d.field.height+2*dy,6,100);
  setRect({x:cx-w/2,y:cy-h/2,width:w,height:h});
 }
 function resize(axis:'width'|'height',value:number){const [cx,cy]=centre(f),w=axis==='width'?value:f.width,h=axis==='height'?value:f.height;setRect({x:cx-w/2,y:cy-h/2,width:w,height:h});}
 const relative=((rotation-position.pose.bodyYaw+540)%360)-180;

 const distance=posedVolume&&options?detectorGeometry(posedVolume,options):null;
 const sidMm=distance?.sidMm??position.exposure.sidCm*10;
 return <article className="registered-positioner" style={{display:'grid',gap:12,padding:12}}>
  <RegionalXrayRoom key={position.id} region={position.region} projection={position.projection} available={!!volume&&!!options} anatomy={anatomy} onAngle={onAngle} onSid={onSid} geometry={{sidMm,detectorWidthMm:dw*10,detectorHeightMm:dh*10,tubeAngleDeg:options?.tubeAngleDeg??position.tubeAngleDeg,sourceDistanceMm:sidMm-(distance?.depthMm??0)/2,beam:position.beam,field:f}}>{light=>
  !volume||!options?<p role="status">Regional anatomy is loading or unavailable. No substitute patient is displayed.</p>:<div ref={frame} data-testid="registered-detector" style={{position:'relative',width:'100%',maxWidth:480,margin:'auto',aspectRatio:dw+'/'+dh,overflow:'hidden',border:'1px solid #70869a',borderRadius:5,background:'#111e2b',touchAction:'none'}} onPointerMove={move} onPointerUp={()=>{drag.current=null}} onPointerCancel={()=>{drag.current=null}}>
   <canvas ref={canvas} aria-label="Detector-plane surface of the selected attenuation anatomy" style={{width:'100%',height:'100%',display:'block'}}/>
   {viewport.scale>1&&<div aria-label="Physical image receptor" data-testid="physical-receptor" style={{position:'absolute',pointerEvents:'none',left:viewport.receptor.x+'%',top:viewport.receptor.y+'%',width:viewport.receptor.width+'%',height:viewport.receptor.height+'%',border:'1px dashed #a7c0d4',boxSizing:'border-box'}}><span style={{position:'absolute',bottom:2,left:3,fontSize:10,color:'#d9e8f3'}}>IMAGE RECEPTOR</span></div>}
   <div data-testid="registered-light-field" className="light-field" style={{left:visibleField.x+'%',top:visibleField.y+'%',width:visibleField.width+'%',height:visibleField.height+'%',minWidth:0,minHeight:0,boxSizing:'border-box',visibility:light?'visible':'hidden'}} onPointerDown={e=>start(e,'move')}>
    <span className="field-centre"/><span className="field-label">LIGHT FIELD</span><button className="field-handle" aria-label="Resize collimation" style={{right:0,bottom:0}} onPointerDown={e=>start(e,'resize')}/>
   </div>
  </div>}
  </RegionalXrayRoom>
  {error&&<p role="alert">{error}</p>}
  {position.region==='Chest'&&<small>Chest positioning shows the surrounding upper body beyond the physical receptor. Only the collimated receptor receives the simulated exposure.</small>}
  <small>{volume?.articulation?'Registered joint attenuation; clinical alignment not yet verified.':'Fixed source-derived anatomy; joint repositioning is not supported for this dataset.'} The visible surface and exposure use the same regional tissue and detector coordinates.</small>
  <div style={{display:'grid',gap:8}}>
   <label>Patient rotation relative to projection: {relative}°<input type="range" min="-45" max="45" value={relative} onChange={e=>onRotation(position.pose.bodyYaw+Number(e.target.value))}/></label>
   <label>Patient horizontal position: {patientX}%<input type="range" min="-35" max="35" value={patientX} onChange={e=>onPatient(Number(e.target.value),patientY)}/></label>
   <label>Patient vertical position: {patientY}%<input type="range" min="-35" max="35" value={patientY} onChange={e=>onPatient(patientX,Number(e.target.value))}/></label>
   <label>Field width: {Math.round(f.width)}%<input type="range" min="6" max="100" value={clamp(f.width,6,100)} onChange={e=>resize('width',Number(e.target.value))}/></label>
   <label>Field height: {Math.round(f.height)}%<input type="range" min="6" max="100" value={clamp(f.height,6,100)} onChange={e=>resize('height',Number(e.target.value))}/></label>
  </div>
  {position.patientInstructions.length>0&&<details><summary>Patient communication and positioning guidance</summary><ul>{position.patientInstructions.map((v,i)=><li key={i}>{v}</li>)}</ul></details>}
 </article>;
}
