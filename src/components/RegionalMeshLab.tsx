import {useEffect,useMemo,useRef,useState} from 'react';
import {RegionalXrayRoom} from './RegionalXrayRoom';
import {SimulatorCase,TechniqueConsole} from './TechniqueConsole';
import {ExposureReferenceLibrary} from './ExposureReferenceLibrary';
import {loadRegionalMesh,poseRegionalMesh,regionalDisplayMesh,atlasTorsoDisplay,type RegionalMesh} from '../core/regional-mesh';
import {meshRegion,type MeshRegion} from '../core/mesh-regions';
import {renderRoomSurface} from '../core/room-surface-projection';
import {regionalDetectorCm,positioningViewport} from '../core/detector-workspace';
import {projectElbow,type ElbowModel,type ElbowSettings} from '../core/mesh-elbow';
import type {RadiographicPosition} from '../core/radiographic-positions';
const noElbow:ElbowModel={triangles:[],medial:[0,0,0],lateral:[1,0,0]};
export function RegionalMeshLab({position,onBack}:{position:RadiographicPosition;onBack:()=>void}){
 const region=position.region as MeshRegion,torso=region==='Chest'||region==='Abdomen';
 const [dw,dh]=regionalDetectorCm(position),w=dw*10,h=dh*10;
 const [model,setModel]=useState<RegionalMesh|null>(null),[error,setError]=useState(''),[retry,setRetry]=useState(0),[exposed,setExposed]=useState(false);
 const [flexion,setFlexion]=useState(position.region==='Knee'&&/lateral/i.test(position.projection)?25:0),[showMuscles,setShowMuscles]=useState(!torso),[skinOpacity,setSkinOpacity]=useState(.32),[rotation,setRotation]=useState(0),[x,setX]=useState(0),[y,setY]=useState(0),[kvp,setKvp]=useState(position.exposure.kVp),[mas,setMas]=useState(position.exposure.mAs),[angle,setAngle]=useState(position.tubeAngleDeg),[sid,setSid]=useState(position.exposure.sidCm);
 const [field,setField]=useState({x:10,y:10,width:80,height:80});
 const canvas=useRef<HTMLCanvasElement>(null),frame=useRef<HTMLDivElement>(null),drag=useRef<{x:number;y:number;field:typeof field;resize:boolean}|null>(null);
 useEffect(()=>{let alive=true;setError('');setModel(null);if(!meshRegion(region))return;loadRegionalMesh(region).then(m=>{if(alive)setModel(m)}).catch(e=>{if(alive)setError(String(e))});return()=>{alive=false}},[region,retry]);
 const posed=useMemo(()=>model?poseRegionalMesh(model,region,position.projection,rotation,x,y,flexion,model.registration?.hinge?.distalLayers,model.registration?.hinge?.pivot,model.registration?.hinge?.axis,model.registration?.hinge?.distalDirection):null,[model,region,position.projection,rotation,x,y,flexion]);
 const anatomy=useMemo(()=>posed?torso&&model?.registration?atlasTorsoDisplay(posed,model.registration,showMuscles,skinOpacity):regionalDisplayMesh(posed,showMuscles):null,[posed,showMuscles,skinOpacity,model,torso]);
 const viewport=positioningViewport(position,h),displayField=torso?viewport.toViewport(field):field;
 const geometry={sidMm:sid*10,sourceDistanceMm:sid*10,detectorWidthMm:w,detectorHeightMm:h,tubeAngleDeg:angle,beam:position.beam,field};
 const settings:ElbowSettings={view:'AP',flexion:0,rotation,patientX:x,patientY:y,kVp:kvp,mAs:mas,tubeAngleDeg:angle,sidCm:sid,field:{x:field.x*w/100,y:field.y*h/100,width:field.width*w/100,height:field.height*h/100}};
 const preview=useMemo(()=>posed&&!torso&&!showMuscles?projectElbow(noElbow,settings,{positions:anatomy!.positions,colours:anatomy!.colours,layers:posed.layers.filter(v=>v<(posed.boneCount??3)),boneOnly:true},{width:w,height:h}).surface:null,[posed,showMuscles,anatomy,w,h,angle,sid,torso]);
 const result=useMemo(()=>posed?projectElbow(noElbow,settings,posed,{width:w,height:h}):null,[posed,w,h,kvp,mas,angle,field,sid]);
 const torsoPreview=useMemo(()=>torso&&anatomy?renderRoomSurface(anatomy,geometry,viewport.scale,viewport.offsetYmm):null,[torso,anatomy,sid,angle,w,h,viewport.scale,viewport.offsetYmm]);
 useEffect(()=>{const c=canvas.current;if(!c||!result)return;const ctx=c.getContext('2d');if(!ctx)return;
 const useContext=!exposed&&torsoPreview;c.width=useContext?useContext.width:w;c.height=useContext?useContext.height:h;
 const image=ctx.createImageData(c.width,c.height);image.data.set(exposed?result.radiograph:torsoPreview?.data??preview??result.surface);ctx.putImageData(image,0,0)},[result,preview,torsoPreview,exposed,w,h]);
 function change(fn:()=>void){setExposed(false);fn()}
 const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
 function start(e:React.PointerEvent,resize:boolean){e.stopPropagation();e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);drag.current={x:e.clientX,y:e.clientY,field:{...field},resize};}
 function move(e:React.PointerEvent){const d=drag.current,rect=frame.current?.getBoundingClientRect();if(!d||!rect)return;const dx=(e.clientX-d.x)*100/rect.width*(torso?viewport.scale:1),dy=(e.clientY-d.y)*100/rect.height*(torso?viewport.scale:1);change(()=>setField(d.resize?{...d.field,width:clamp(d.field.width+dx,5,100),height:clamp(d.field.height+dy,5,100)}:{...d.field,x:clamp(d.field.x+dx,-80,100),y:clamp(d.field.y+dy,-80,100)}));}
 return <section className="sim-workspace"><SimulatorCase position={position} onBack={onBack} ready={!!model}/><div className="sim-workspace-grid"><div>
 {error?<div role="alert">{error}<button onClick={()=>setRetry(v=>v+1)}>Retry anatomy</button></div>:!model?<p role="status">Loading regional anatomy…</p>:null}
 <RegionalXrayRoom region={region} projection={position.projection} available={!!model&&!exposed} exposed={exposed} anatomy={anatomy} onAngle={v=>change(()=>setAngle(v))} onSid={v=>change(()=>setSid(v))} geometry={geometry}>{light=><div ref={frame} data-testid="registered-detector" style={{position:'relative',aspectRatio:w+'/'+h,maxWidth:480,margin:'auto',background:'#111e2b',border:'1px solid #7893a8',overflow:'hidden',touchAction:'none'}} onPointerMove={move} onPointerUp={()=>{drag.current=null}} onPointerCancel={()=>{drag.current=null}}>
 <canvas ref={canvas} width={w} height={h} aria-label={exposed?'Regional skeletal radiograph':'Regional skeletal positioning surface'} style={{width:'100%',height:'100%',display:'block'}}/>
 {torso&&!exposed&&<div data-testid="physical-receptor" style={{position:'absolute',pointerEvents:'none',left:viewport.receptor.x+'%',top:viewport.receptor.y+'%',width:viewport.receptor.width+'%',height:viewport.receptor.height+'%',border:'1px dashed #a7c0d4',boxSizing:'border-box'}}/>}
 {light&&model&&!exposed&&<div data-testid="registered-light-field" className="light-field" style={{left:displayField.x+'%',top:displayField.y+'%',width:displayField.width+'%',height:displayField.height+'%',minWidth:0,minHeight:0}} onPointerDown={e=>start(e,false)}><span className="field-centre"/><span className="field-label">LIGHT FIELD</span><button className="field-handle" aria-label="Resize collimation" onPointerDown={e=>start(e,true)}/></div>}
 </div>}</RegionalXrayRoom>
 {torso?<small>Open Anatomy 3D / BodyParts3D reference male anatomy · registered skin, organs and bones · approximate tissue attenuation, fixed torso pose, not a clinical image. <a href="/anatomy/open-atlas/ATTRIBUTION.md">Source and attribution</a> · <a href="/anatomy/open-atlas/LICENSE-MODELS.md">CC BY 4.0</a>.</small>:<small>Atlas-derived bones and muscles · approximate attenuation and joint deformation. No skin, fat, patient-specific anatomy or clinical projection validation. <a href="/anatomy/radregistry-source/SOURCE.txt">Source and attribution</a> · <a href="/anatomy/radregistry-source/LICENSE">CC BY-SA 4.0</a>.</small>}
 {torso&&<label>Skin opacity <input aria-label="Skin opacity" type="range" min="0" max="1" step=".05" value={skinOpacity} onChange={e=>setSkinOpacity(+e.target.value)}/><output>{Math.round(skinOpacity*100)}%</output></label>}
 <div className="stage-actions"><button aria-pressed={!showMuscles} onClick={()=>setShowMuscles(v=>!v)}>{showMuscles?(torso?'Hide muscles':'Show bones'):'Show muscles'}</button></div><details open><summary>Positioning adjustments</summary>{model?.registration?.hinge&&<label>Joint flexion (°)<input aria-label="Regional joint flexion" type="range" min={region==='Knee'?0:-35} max={region==='Knee'?110:60} value={flexion} onChange={e=>change(()=>setFlexion(+e.target.value))}/><output>{flexion}°</output></label>}<label>Rotation (°)<input type="range" min="-45" max="45" value={rotation} onChange={e=>change(()=>setRotation(+e.target.value))}/></label><label>Horizontal position (mm)<input type="range" min="-100" max="100" value={x} onChange={e=>change(()=>setX(+e.target.value))}/></label><label>Vertical position (mm)<input type="range" min="-100" max="100" value={y} onChange={e=>change(()=>setY(+e.target.value))}/></label></details>
 <button onClick={()=>setExposed(false)}>Position patient</button>
 {exposed&&<ExposureReferenceLibrary key={position.id} initialId={position.id} mode="review"/>}
 </div><div><TechniqueConsole position={position} kvp={kvp} mas={mas} sid={sid} grid={false} onSid={v=>change(()=>setSid(v))} onKvp={v=>change(()=>setKvp(v))} onMas={v=>change(()=>setMas(v))} ready={!!model&&!error} onExpose={()=>setExposed(true)}/><details><summary>Projection guidance</summary><ul>{position.patientInstructions.map((s,i)=><li key={i}>{s}</li>)}</ul></details></div></div></section>;
}
