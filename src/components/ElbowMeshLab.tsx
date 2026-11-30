import {AcquisitionMode,ManualFieldControls,RecommendedAOI,ExposureCritique} from './ManualExposureControls';
import {manualStart,teachingTarget,type ExposureMode,type Field} from '../core/manual-exposure';
import {SimulatorCase,TechniqueConsole} from './TechniqueConsole';
import {ExposureReferenceLibrary} from './ExposureReferenceLibrary';
import React,{useEffect,useMemo,useRef,useState} from 'react';
import {loadElbowMesh,projectElbow,poseElbowWithEnvelope,elbowEnvelopeDisplay,ELBOW_PIXELS,type ElbowModel,type ElbowSettings} from '../core/mesh-elbow';
import {renderRoomSurface} from '../core/room-surface-projection';
import {RegionalXrayRoom} from './RegionalXrayRoom';
import type {RadiographicPosition} from '../core/radiographic-positions';
const {width:w,height:h}=ELBOW_PIXELS;
export function ElbowMeshLab({position,onBack,onAccept}:{position:RadiographicPosition;onBack:()=>void;onAccept?:()=>void}){
 const view=position.projection==='Lateral'?'Lateral':'AP';
 const [usedAid,setUsedAid]=useState(false);
 const [reviewed,setReviewed]=useState(false);
 const [mode,setMode]=useState<ExposureMode>('preset'),[showAOI,setShowAOI]=useState(false);
 const [model,setModel]=useState<ElbowModel|null>(null),[error,setError]=useState(''),[exposed,setExposed]=useState(false);
 const [settings,setSettings]=useState<ElbowSettings>({view,flexion:view==='Lateral'?90:0,rotation:0,patientX:0,patientY:0,field:{x:20,y:20,width:260,height:200},kVp:position.exposure.kVp,mAs:position.exposure.mAs,tubeAngleDeg:position.tubeAngleDeg,sidCm:position.exposure.sidCm,detector:{grid:!!position.exposure.grid,seed:1,scatterStrength:.08}});
 const [retry,setRetry]=useState(0),[skinOpacity,setSkinOpacity]=useState(.8);
 const wasExposed=useRef(false),canvas=useRef<HTMLCanvasElement>(null),frame=useRef<HTMLDivElement>(null);
 const drag=useRef<{mode:'move'|'size';x:number;y:number;field:ElbowSettings['field']}|null>(null);
 useEffect(()=>{let alive=true;setError('');setModel(null);loadElbowMesh().then(m=>{if(alive)setModel(m)}).catch(e=>{if(alive)setError(String(e))});return()=>{alive=false}},[retry]);
 const posed=useMemo(()=>model?poseElbowWithEnvelope(model,settings):null,[model,settings.flexion,settings.rotation,settings.view,settings.patientX,settings.patientY,settings.showMuscles]);
 const anatomy=useMemo(()=>posed?elbowEnvelopeDisplay(posed,skinOpacity):null,[posed,skinOpacity]);
 const geometry={sidMm:(settings.sidCm??position.exposure.sidCm)*10,sourceDistanceMm:(settings.sidCm??position.exposure.sidCm)*10,detectorWidthMm:w,detectorHeightMm:h,tubeAngleDeg:settings.tubeAngleDeg??0,beam:position.beam,field:{x:settings.field.x/w*100,y:settings.field.y/h*100,width:settings.field.width/w*100,height:settings.field.height/h*100}};
 const preview=useMemo(()=>!exposed&&anatomy?renderRoomSurface(anatomy,geometry):null,[exposed,anatomy,settings.sidCm,settings.tubeAngleDeg]);
 const target=useMemo(()=>posed?teachingTarget(position,posed,w,h,settings):null,[position,posed,settings]);
 const result=useMemo(()=>exposed&&model&&posed?projectElbow(model,settings,posed):null,[exposed,model,settings,posed]);
 useEffect(()=>{const c=canvas.current;if(!c)return;const ctx=c.getContext('2d');if(!ctx)return;
 const surface=!exposed?preview:null,pixels=exposed?result?.radiograph:surface?.data;
 c.width=surface?.width??w;c.height=surface?.height??h;
 c.dataset.renderState=pixels?(exposed?'exposed':'positioning'):'unavailable';c.dataset.anatomyPixels=String(surface?.visible??0);
 c.dataset.attenuatingPixels=String(exposed&&result?result.lineIntegral.reduce((n,v)=>n+Number(v>.05),0):0);
 if(pixels){const img=ctx.createImageData(c.width,c.height);img.data.set(pixels);ctx.putImageData(img,0,0);}
 if(exposed&&!wasExposed.current&&pixels)c.closest('[data-testid="tube-eye-viewport"]')?.scrollIntoView({block:'start',behavior:'instant'});wasExposed.current=exposed},[result,exposed,preview]);
 function switchMode(next:ExposureMode,fresh=false){if(!fresh&&next===mode){if(next==='preset')setUsedAid(true);return;}
  if(fresh)setUsedAid(false);else if(next==='preset')setUsedAid(true);
  setReviewed(false);setExposed(false);setMode(next);setShowAOI(false);const m=manualStart(w,h);setSettings(s=>({...s,kVp:next==='manual'?m.kVp:position.exposure.kVp,mAs:next==='manual'?m.mAs:position.exposure.mAs,sidCm:next==='manual'?m.sidCm:position.exposure.sidCm,field:next==='manual'?m.field:{x:20,y:20,width:260,height:200},detector:{...s.detector!,grid:next==='manual'?m.grid:!!position.exposure.grid}}));}
 function update(p:Partial<ElbowSettings>){setExposed(false);setSettings(s=>({...s,...p}))}
 function field(p:Partial<ElbowSettings['field']>){setExposed(false);setSettings(s=>({...s,field:{...s.field,...p}}))}
 function startField(e:React.PointerEvent,mode:'move'|'size'){e.preventDefault();e.stopPropagation();e.currentTarget.setPointerCapture(e.pointerId);drag.current={mode,x:e.clientX,y:e.clientY,field:{...settings.field}};}
 function moveField(e:React.PointerEvent){const d=drag.current,r=frame.current?.getBoundingClientRect();if(!d||!r)return;const dx=(e.clientX-d.x)*w/r.width,dy=(e.clientY-d.y)*h/r.height;if(d.mode==='move')field({x:Math.max(-w,Math.min(w,d.field.x+dx)),y:Math.max(-h,Math.min(h,d.field.y+dy))});else field({width:Math.max(30,Math.min(w,d.field.width+dx)),height:Math.max(30,Math.min(h,d.field.height+dy))});}
 const sliders:[string,keyof Pick<ElbowSettings,'flexion'|'rotation'|'patientX'|'patientY'|'kVp'|'mAs'>,number,number,number][]=[
 ['Elbow flexion (°)','flexion',0,130,1],['Axial rotation relative to projection (°)','rotation',-45,45,1],['Patient horizontal translation (mm)','patientX',-100,100,1],['Patient vertical translation (mm)','patientY',-100,100,1]];
 return <section className="sim-workspace"><SimulatorCase showGuidance={showAOI} position={position} onBack={onBack} ready={!!model}/><div className="sim-workspace-grid"><div><p>Articulated left humerus, radius, ulna and 27 source muscle structures. Educational musculoskeletal projection: muscle deformation and attenuation are approximate; synthetic skin/fat-equivalent envelope, approximate material attenuation and divergent rays; approximate scatter and quantum noise; clinical pose validation remains outstanding.</p>
 {error?<div role="alert"><p>{error}</p><button onClick={()=>setRetry(v=>v+1)}>Retry anatomy loading</button></div>:!model?<p role="status">Loading regional anatomical model…</p>:null}
 <AcquisitionMode assisted={usedAid} onFresh={()=>{setSettings(s=>({...s,flexion:view==='Lateral'?90:0,rotation:0,patientX:0,patientY:0,tubeAngleDeg:position.tubeAngleDeg}));switchMode('manual',true)}} mode={mode} showAOI={showAOI} onMode={switchMode} onAOI={v=>{setExposed(false);if(v)setUsedAid(true);setShowAOI(v)}}/>
 <RegionalXrayRoom region={position.region} projection={position.projection} available={!!model&&!exposed} exposed={exposed} anatomy={anatomy} onAngle={v=>update({tubeAngleDeg:v})} onSid={v=>update({sidCm:v})} lockSid={mode==='preset'} geometry={{sidMm:(settings.sidCm??position.exposure.sidCm)*10,sourceDistanceMm:(settings.sidCm??position.exposure.sidCm)*10,detectorWidthMm:w,detectorHeightMm:h,tubeAngleDeg:settings.tubeAngleDeg??0,beam:position.beam,field:{x:settings.field.x/w*100,y:settings.field.y/h*100,width:settings.field.width/w*100,height:settings.field.height/h*100}}}>{light=><div ref={frame} className={exposed?'exposure-result-frame':undefined} onPointerMove={moveField} onPointerUp={()=>{drag.current=null}} onPointerCancel={()=>{drag.current=null}} style={{touchAction:'none',position:'relative',width:'100%',maxWidth:exposed?`min(540px, max(160px, calc(${100*w/h}dvh - ${260*w/h}px)))`:540,aspectRatio:'30/24',background:'#101d29',margin:'auto',overflow:'hidden',border:'1px solid #73879b'}}>
 <canvas ref={canvas} width={w} height={h} aria-label={exposed?'Simulated skeletal radiograph':'Articulated elbow skeletal surface'} style={{width:'100%',height:'100%',display:'block'}}/>
 {showAOI&&!exposed&&target&&<RecommendedAOI field={target.field} w={w} h={h} basis={target.basis} position={position}/>}
 {!exposed&&model&&light&&<div className="light-field" style={{left:settings.field.x/w*100+'%',top:settings.field.y/h*100+'%',width:settings.field.width/w*100+'%',height:settings.field.height/h*100+'%',minWidth:0,minHeight:0,boxSizing:'border-box'}} onPointerDown={e=>startField(e,'move')} data-testid="elbow-light-field"><span className="field-centre"/><span className="field-label">LIGHT FIELD</span><button type="button" className="field-handle" aria-label="Resize elbow collimation" style={{right:0,bottom:0}} onPointerDown={e=>startField(e,'size')}/></div>}
 </div>}</RegionalXrayRoom>
 {mode==='manual'&&!exposed&&<ManualFieldControls field={settings.field} w={w} h={h} onChange={(f:Field)=>update({field:f})}/>}
 {mode==='manual'&&!usedAid&&exposed&&result&&target&&<ExposureCritique position={position} settings={settings} target={target.field} basis={target.basis} w={w} h={h} result={result} reviewed={reviewed} onReview={()=>setReviewed(true)}/>}
 <p>Left · tabletop image receptor 30 × 24 cm · approximate musculoskeletal divergent-beam projection</p>
 <details><summary>Positioning adjustments</summary><div style={{display:'grid',gap:8}}>{sliders.map(([label,key,min,max,step])=><label key={key}>{label}: <b>{settings[key]}</b><input type="range" min={min} max={max} step={step} value={settings[key]} onChange={e=>update({[key]:Number(e.target.value)})}/></label>)}
 <label>Field horizontal offset (mm): {settings.field.x}<input type="range" min="-100" max="250" value={settings.field.x} onChange={e=>field({x:+e.target.value})}/></label>
 <label>Field vertical offset (mm): {settings.field.y}<input type="range" min="-100" max="200" value={settings.field.y} onChange={e=>field({y:+e.target.value})}/></label>
 <label>Field width (mm): {settings.field.width}<input type="range" min="30" max="300" value={settings.field.width} onChange={e=>field({width:+e.target.value})}/></label>
 <label>Field height (mm): {settings.field.height}<input type="range" min="30" max="240" value={settings.field.height} onChange={e=>field({height:+e.target.value})}/></label></div></details>
 <label>Skin opacity <input aria-label="Elbow skin opacity" type="range" min="0" max="1" step=".05" value={skinOpacity} onChange={e=>setSkinOpacity(+e.target.value)}/><output>{Math.round(skinOpacity*100)}%</output></label>
 <div className="stage-actions"><button onClick={()=>setExposed(false)}>Position</button></div>
 {exposed&&mode==='manual'&&!usedAid&&reviewed&&<details><summary>Compare with clinical reference</summary><ExposureReferenceLibrary key={position.id} initialId={position.id} mode="review"/></details>}
 {showAOI&&<details><summary>Positioning guidance</summary><ul>{position.patientInstructions.map((s,i)=><li key={i}>{s}</li>)}</ul></details>}
 <small>Source: <a href="https://github.com/lucgrn3/anatomy-models">Anatomy 3D models / Data Value Consulting</a>, CC BY-SA 4.0. <a href="/anatomy/radregistry-source/SOURCE.txt">Attribution</a> · <a href="/anatomy/radregistry-source/credits.json">Per-structure credits</a> · <a href="/anatomy/radregistry-source/LICENSE">Licence</a>.</small>
 </div><div><TechniqueConsole doseField={settings.field} doseResult={result} mode={mode} position={position} kvp={settings.kVp} mas={settings.mAs} sid={settings.sidCm??position.exposure.sidCm} grid={settings.detector?.grid??false} onGrid={v=>update({detector:{...settings.detector!,grid:v}})} onSid={v=>update({sidCm:v})} onKvp={v=>update({kVp:v})} onMas={v=>update({mAs:v})} onExpose={()=>{setReviewed(false);if(mode==='preset')setUsedAid(true);setSettings(s=>({...s,detector:{...s.detector!,seed:(s.detector?.seed??1)+1}}));setExposed(true)}} unavailable={!!error} ready={!!model&&!error} exposed={exposed} onAccept={onAccept} onRepeat={()=>setExposed(false)} exposeLabel="Expose skeletal model"/></div></div></section>;
}
