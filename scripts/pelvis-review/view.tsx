import React,{useEffect,useMemo,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {XrayRoom3D} from '../../src/components/XrayRoom3D';
import {atlasTorsoDisplay,decodeRegionalMesh,poseRegionalMesh,type RegionalMesh,type RegionalRegistration} from '../../src/core/regional-mesh';
import {renderRoomSurface} from '../../src/core/room-surface-projection';
import {exposeReview,receptor,reviewSettings,type ReviewScatter} from './exposure';
import {matchesSymphysisReceipt,symphysisPatches,type SymphysisReceipt} from './symphysis';
import {supportSharedPelvis} from './support';

if(!import.meta.env.DEV)throw Error('Research route must stay local');
const {width,height}=receptor,sidMm=1100;
const empty=new Float32Array(0);
function Review({candidate,symphysis}:{candidate:RegionalMesh;symphysis:SymphysisReceipt|null}){
 const [angle,setAngle]=useState(0),[x,setX]=useState(0),[y,setY]=useState(0);
 const [open,setOpen]=useState(false),[expose,setExpose]=useState(false);
 const [showJoint,setShowJoint]=useState(false);
 const canTrace=!!symphysis&&expose&&angle===0&&x===0&&y===0;
 const [scatter,setScatter]=useState<ReviewScatter>('baseline');
 const {pose,liftMm}=useMemo(()=>supportSharedPelvis(poseRegionalMesh(candidate,'Pelvis','AP',angle,x,y)),[candidate,angle,x,y]);
 const anatomy=useMemo(()=>{
  const visible=atlasTorsoDisplay(pose,candidate.registration!,false,1);
  return {...visible,positions:empty,colours:empty};
 },[pose,candidate]);
 const geometry={sidMm,sourceDistanceMm:sidMm,beam:'vertical' as const,detectorWidthMm:width,detectorHeightMm:height,tubeAngleDeg:0,field:open?{x:0,y:0,width:100,height:100}:{x:50,y:50,width:0,height:0}};
 const screen=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const canvas=screen.current!;
  const ctx=canvas.getContext('2d')!;
  if(!expose){
   const image=renderRoomSurface(anatomy,geometry);
   canvas.width=image.width;canvas.height=image.height;
   ctx.putImageData(new ImageData(new Uint8ClampedArray(image.data),image.width,image.height),0,0);
   canvas.dataset.state='positioning';
   canvas.dataset.visible=String(image.visible);
   return;
  }
  const result=exposeReview(pose,reviewSettings(angle,x,y,scatter));
  canvas.width=width;canvas.height=height;
  ctx.putImageData(new ImageData(new Uint8ClampedArray(result.radiograph),width,height),0,0);
  canvas.dataset.state='exposed';
  canvas.dataset.scatter=scatter;
  canvas.dataset.visible=String(result.lineIntegral.filter(v=>v>.05).length);
 },[expose,angle,x,y,pose,anatomy,open,scatter]);
 const adjust=(set:(v:number)=>void,v:number)=>{setExpose(false);setShowJoint(false);set(v);};
 return <><h1>AP pelvis: local research preview</h1><p>Unqualified, fixed atlas pose. The skin, bone and X-ray share one transform. The regional surface has artificial ends outside the nominal detector field. This is not a teaching projection.</p><p>Atlas: <a href="/anatomy/open-atlas/ATTRIBUTION.md">Open Anatomy 3D and BodyParts3D attribution</a>, CC BY 4.0.</p>
 <main><div><XrayRoom3D geometry={geometry} anatomy={anatomy} fitAnatomy context light={open} tube={false}/>
 <label>Rotation <input aria-label="Rotation" type="range" min="-35" max="35" value={angle} onChange={e=>adjust(setAngle,+e.target.value)}/><output>{angle}°</output></label>
 <label>Horizontal position <input aria-label="Horizontal position" type="range" min="-35" max="35" value={x} onChange={e=>adjust(setX,+e.target.value)}/><output>{x} mm</output></label>
 <label>Vertical position <input aria-label="Vertical position" type="range" min="-35" max="35" value={y} onChange={e=>adjust(setY,+e.target.value)}/><output>{y} mm</output></label>
 <p>Shared support adjustment: <output>{liftMm.toFixed(1)} mm</output></p></div>
 <div><div className="receptor-frame"><canvas data-testid="pelvis-review-receptor" aria-label={expose?'Simulated AP pelvis X-ray':'Tube’s-eye preview'} ref={screen}/>
 {canTrace&&showJoint&&<svg data-testid="joint-ray-patches" aria-hidden="true" viewBox={`0 0 ${width} ${height}`}>
 {symphysisPatches.map(({x,y,label})=><rect key={`${x}:${y}`} x={x-1} y={y-1} width="3" height="3"
 fill="none" stroke={label==='Joint'?'#ffd375':'#8cefff'} strokeWidth="1" vectorEffect="non-scaling-stroke"/>)}
 </svg>}</div>
 <div><button onClick={()=>{setExpose(false);setShowJoint(false);setOpen(s=>!s)}}>{open?'Close test field':'Open full test field'}</button><button disabled={!open} onClick={()=>{setScatter('baseline');setShowJoint(false);setExpose(s=>!s)}}>{expose?'Return to positioning':'Simulate exposure'}</button></div>
 {expose&&<fieldset><legend>Compare detector scatter estimates</legend>
 <p>Same pose, field and exposure. Neither estimate is calibrated. This changes detected scatter, not bone anatomy.</p>
 <label><input type="radio" name="scatter" checked={scatter==='baseline'} onChange={()=>setScatter('baseline')}/> Baseline scatter</label>
 <label><input type="radio" name="scatter" checked={scatter==='transmitted'} onChange={()=>setScatter('transmitted')}/> Transmitted scatter</label>
 </fieldset>}
 {canTrace&&<fieldset><legend>Trace the pubic joint</legend>
 <label><input type="checkbox" checked={showJoint} onChange={e=>setShowJoint(e.currentTarget.checked)}/> Show measured detector patches</label>
 {showJoint&&symphysis&&<div><p>Amber marks the joint; cyan marks the neighbouring bone. The posed hip bones do not cross either amber patch. The upper patch still crosses {symphysis.upper[1].posteriorMm.toFixed(1)} mm of posterior sacrum/coccyx along the beam; the lower patch crosses none. This is superimposition, not a fused joint.</p>
 <p>The outlining boxes do not change detector pixels. These measurements describe this atlas at the tested neutral pose only.</p></div>}
 </fieldset>}</div></main></>;
}
async function load(){
 const [meta,bytes]=await Promise.all([fetch('./data/candidate.json'),fetch('./data/candidate.bin')]);
 if(!meta.ok||!bytes.ok||bytes.headers.get('content-type')?.includes('text/html'))throw Error('Generate the local candidate using scripts/prepare-shared-pelvis-review.ts.');
 const config=await meta.json() as {qualified:boolean;sourceSha256:string;sha256:string;registration:RegionalRegistration};
 const buffer=await bytes.arrayBuffer();
 if(buffer.byteLength>20*1024*1024)throw Error('Local research candidate is too large');
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer)),v=>v.toString(16).padStart(2,'0')).join('');
 const mesh=decodeRegionalMesh(buffer);
 if(config.qualified!==false||config.sourceSha256!=='3ef52a612642317c6080f862a397cf952d31f1bb8a8f463515a6d5633e0eb787'||hash!==config.sha256||config.registration.region!=='Pelvis'||config.registration.bones.length!==mesh.boneCount||config.registration.materials?.length!==mesh.structures)throw Error('Research candidate integrity check failed.');
 const receipt=await fetch('./data/symphysis.json').then(async r=>r.ok?await r.json():null).catch(()=>null);
 const symphysis=matchesSymphysisReceipt(receipt,hash)?receipt:null;
 return {candidate:{...mesh,registration:config.registration},symphysis};
}
const root=createRoot(document.getElementById('root')!);
root.render(<p>Loading local research candidate…</p>);
load().then(result=>root.render(<Review {...result}/>)).catch(error=>root.render(<p role="alert">{String(error)}</p>));
