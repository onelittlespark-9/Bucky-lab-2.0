import {seatApElbowOnTable} from '../core/mesh-table-support';
import {AnatomyDisplay,POSITIONING_SKIN_OPACITY} from './AnatomyDisplay';
import {PatientPositionPad} from './PatientPositionPad';
import {CollimationOverlay} from './CollimationOverlay';
import {AcquisitionMode,ManualFieldControls,RecommendedAOI,ExposureCritique,DirectionalCorrection,type CorrectionSnapshot} from './ManualExposureControls';
import {manualStart,automaticField,collimationOpen,teachingTarget,type ExposureMode} from '../core/manual-exposure';
import {SimulatorCase,TechniqueConsole} from './TechniqueConsole';
import {ExposureReferenceLibrary} from './ExposureReferenceLibrary';
import {useEffect,useMemo,useRef,useState} from 'react';
import {loadElbowMesh,projectElbow,poseElbowWithEnvelope,elbowEnvelopeDisplay,ELBOW_PIXELS,type ElbowModel,type ElbowSettings} from '../core/mesh-elbow';
import {renderPositioningSurface} from '../core/room-surface-projection';
import {INBOARD_RECEPTOR_MARKER_PLACES,RECEPTOR_MARKER_PLACES,receptorMarkerStrokes,type ReceptorMarkerPlace} from '../core/receptor-marker';
import {elbowDetectorRotationLimits,ELBOW_AXIAL_DIAL_LIMIT_DEG} from '../core/elbow-detector-clearance';
import {RegionalXrayRoom} from './RegionalXrayRoom';
import type {RadiographicPosition} from '../core/radiographic-positions';
const {width:w,height:h}=ELBOW_PIXELS;
export function ElbowMeshLab({position,onBack,onAccept}:{position:RadiographicPosition;onBack:()=>void;onAccept?:()=>void}){
 const view=position.projection==='Lateral'?'Lateral':'AP';
 const [usedAid,setUsedAid]=useState(false);
 const [reviewed,setReviewed]=useState(false);
 const [lastCorrection,setLastCorrection]=useState<CorrectionSnapshot|null>(null);
 const [mode,setMode]=useState<ExposureMode>('preset'),[showAOI,setShowAOI]=useState(false);
 const [model,setModel]=useState<ElbowModel|null>(null),[error,setError]=useState(''),[exposed,setExposed]=useState(false);
 const [requested,setSettings]=useState<ElbowSettings>({view,flexion:view==='Lateral'?90:0,rotation:0,patientX:0,patientY:0,field:automaticField(w,h),kVp:position.exposure.kVp,mAs:position.exposure.mAs,tubeAngleDeg:position.tubeAngleDeg,sidCm:position.exposure.sidCm,detector:{grid:!!position.exposure.grid,seed:1,scatterStrength:.08}});
 const [retry,setRetry]=useState(0),[skinOpacity,setSkinOpacity]=useState(POSITIONING_SKIN_OPACITY);
 const wasExposed=useRef(false),canvas=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{let alive=true;setError('');setModel(null);loadElbowMesh().then(m=>{if(alive)setModel(m)}).catch(e=>{if(alive)setError(String(e))});return()=>{alive=false}},[retry]);
 const neutral=useMemo(()=>model?poseElbowWithEnvelope(model,{...requested,rotation:0,patientX:0,patientY:0}):null,[model,requested.view,requested.flexion]);
 const limits=useMemo(()=>neutral?elbowDetectorRotationLimits(neutral):null,[neutral]);
 const rotation=limits?Math.max(limits.min,Math.min(limits.max,requested.rotation)):requested.rotation;
 const settings=useMemo(()=>({...requested,rotation}),[requested,rotation]);
 const resolved=useMemo(()=>{
  if(!model||!limits?.clearsAtNeutral)return null;
  const base=rotation||settings.patientX||settings.patientY?poseElbowWithEnvelope(model,settings):neutral;
  if(!base)return null;
  return view==='AP'?seatApElbowOnTable(base,{detectorWidthMm:w,detectorHeightMm:h,beam:position.beam}):{pose:base,correctionMm:0};
 },[model,limits,neutral,rotation,settings.patientX,settings.patientY,view,position.beam]);
 const posed=resolved?.pose??null;
 const rotationLimited=rotation!==requested.rotation;
 const anatomy=useMemo(()=>posed?elbowEnvelopeDisplay(posed,skinOpacity,true):null,[posed,skinOpacity]);
 const geometry={sidMm:(settings.sidCm??position.exposure.sidCm)*10,sourceDistanceMm:(settings.sidCm??position.exposure.sidCm)*10,detectorWidthMm:w,detectorHeightMm:h,tubeAngleDeg:settings.tubeAngleDeg??0,beam:position.beam,field:{x:settings.field.x/w*100,y:settings.field.y/h*100,width:settings.field.width/w*100,height:settings.field.height/h*100}};
 const preview=useMemo(()=>!exposed&&anatomy?renderPositioningSurface(anatomy,geometry):null,[exposed,anatomy,settings.sidCm,settings.tubeAngleDeg]);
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
  setLastCorrection(null);setReviewed(false);setExposed(false);setMode(next);setShowAOI(false);const m=manualStart(w,h);setSettings(s=>({...s,kVp:next==='manual'?m.kVp:position.exposure.kVp,mAs:next==='manual'?m.mAs:position.exposure.mAs,sidCm:next==='manual'?m.sidCm:position.exposure.sidCm,field:next==='manual'?m.field:automaticField(w,h),...(next==='preset'?{flexion:view==='Lateral'?90:0,rotation:0,patientX:0,patientY:0,tubeAngleDeg:position.tubeAngleDeg}:{}),detector:{...s.detector!,grid:next==='manual'?m.grid:!!position.exposure.grid}}));}
 function update(p:Partial<ElbowSettings>){setExposed(false);setSettings(s=>({...s,...p}))}
 const sliders:[string,keyof Pick<ElbowSettings,'flexion'|'rotation'|'patientX'|'patientY'|'kVp'|'mAs'>,number,number,number][]=[
 ['Elbow flexion (°)','flexion',0,130,1],['Axial rotation relative to projection (°)','rotation',-ELBOW_AXIAL_DIAL_LIMIT_DEG,ELBOW_AXIAL_DIAL_LIMIT_DEG,1],['Patient horizontal translation (mm)','patientX',-100,100,1],['Patient vertical translation (mm)','patientY',-100,100,1]];
 return <section className="sim-workspace" data-elbow-support-mm={view==='AP'?resolved?.correctionMm.toFixed(3):undefined}><SimulatorCase showGuidance={showAOI} position={position} onBack={onBack} ready={!!model}/><div className="sim-workspace-grid"><div><p>Articulated left humerus, radius, ulna and 27 source muscle structures. Educational musculoskeletal projection: muscle deformation and attenuation are approximate; synthetic skin/fat-equivalent envelope, approximate material attenuation and divergent rays; approximate scatter and quantum noise; clinical pose validation remains outstanding.</p>
 {error?<div role="alert"><p>{error}</p><button onClick={()=>setRetry(v=>v+1)}>Retry anatomy loading</button></div>:!model?<p role="status">Loading regional anatomical model…</p>:null}
 <AcquisitionMode assisted={usedAid} onFresh={()=>{setSettings(s=>({...s,flexion:view==='Lateral'?90:0,rotation:0,patientX:0,patientY:0,tubeAngleDeg:position.tubeAngleDeg,receptorMarker:undefined}));switchMode('manual',true)}} mode={mode} showAOI={showAOI} onMode={switchMode} onAOI={v=>{setExposed(false);if(v)setUsedAid(true);setShowAOI(v)}}/>
 <RegionalXrayRoom region={position.region} projection={position.projection} available={!!model&&!exposed} exposed={exposed} anatomy={anatomy} onAngle={v=>update({tubeAngleDeg:v})} onSid={v=>update({sidCm:v})} lockSid={mode==='preset'} geometry={{sidMm:(settings.sidCm??position.exposure.sidCm)*10,sourceDistanceMm:(settings.sidCm??position.exposure.sidCm)*10,detectorWidthMm:w,detectorHeightMm:h,tubeAngleDeg:settings.tubeAngleDeg??0,beam:position.beam,field:{x:settings.field.x/w*100,y:settings.field.y/h*100,width:settings.field.width/w*100,height:settings.field.height/h*100}}}>{light=><><div className={exposed?'exposure-result-frame':undefined} style={{position:'relative',width:'100%',maxWidth:exposed?`min(540px, max(160px, calc(${100*w/h}dvh - ${260*w/h}px)))`:540,aspectRatio:'30/24',background:'#101d29',margin:'auto',overflow:'hidden',border:'1px solid #73879b'}}>
 <canvas ref={canvas} width={w} height={h} data-receptor-marker-samples={exposed&&result&&'markerSamples' in result?result.markerSamples:undefined} aria-label={exposed?'Simulated skeletal radiograph':'Articulated elbow skeletal surface'} style={{width:'100%',height:'100%',display:'block'}}/>
 {!exposed&&settings.receptorMarker&&<svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Left marker on the receptor" data-testid="elbow-receptor-marker" style={{position:'absolute',inset:0,width:'100%',height:'100%',zIndex:9,pointerEvents:'none'}}>
  {receptorMarkerStrokes(settings.receptorMarker,w,h).map((r,i)=><rect key={i} {...r} fill="#fbe780" stroke="#13283a" strokeWidth=".7"/>)}
 </svg>}
 {showAOI&&!exposed&&target&&<RecommendedAOI field={target.field} w={w} h={h} basis={target.basis} position={position}/>}
 {!exposed&&model&&<CollimationOverlay field={settings.field} display={geometry.field} w={w} h={h} light={light} testId="elbow-light-field" onChange={f=>update({field:f})}/> }
 </div>
 {!exposed&&model&&<PatientPositionPad viewport={canvas} x={settings.patientX} y={settings.patientY} w={w} h={h} yDirection={1} onChange={(patientX,patientY)=>update({patientX,patientY})}/>}</>}</RegionalXrayRoom>
 {!exposed&&model&&<label>Left (L) marker on receptor<select aria-label="Left (L) marker on receptor" value={settings.receptorMarker??''} onChange={e=>update({receptorMarker:(e.target.value||undefined) as ReceptorMarkerPlace|undefined})}>
  <option value="">No marker placed</option>
  <optgroup label="Farther from the detector edge">{INBOARD_RECEPTOR_MARKER_PLACES.map(place=><option value={place} key={place}>{place.startsWith('upper-left')?'Upper left, inboard':'Upper right, inboard'}</option>)}</optgroup>
  <optgroup label="Near the detector edge">{RECEPTOR_MARKER_PLACES.map(place=><option value={place} key={place}>{place[0].toUpperCase()+place.slice(1).replace('-',' ')}</option>)}</optgroup>
 </select><small>Check placement in the tube’s-eye view. If the field clips the marker, move the marker rather than opening the field just to include it. Keep it clear of the anatomy.</small></label>}
 {!exposed&&lastCorrection&&<DirectionalCorrection {...lastCorrection} w={w} h={h} previous/>}
 {!exposed&&<ManualFieldControls field={settings.field} w={w} h={h} onChange={f=>update({field:f})}/>}
 {mode==='manual'&&!usedAid&&exposed&&result&&target&&<ExposureCritique position={position} settings={settings} target={target.field} basis={target.basis} w={w} h={h} result={result} reviewed={reviewed} onReview={()=>{setLastCorrection({target:target.field,field:settings.field});setReviewed(true)}}/>}
 <p>Left · tabletop image receptor 30 × 24 cm · approximate musculoskeletal divergent-beam projection</p>
 <details><summary>Positioning adjustments</summary><div style={{display:'grid',gap:8}}>{sliders.map(([label,key,min,max,step])=><label key={key}>{label}: <b>{settings[key]}</b><input type="range" min={min} max={max} step={step} value={requested[key]} onChange={e=>update({[key]:Number(e.target.value)})}/></label>)}
 </div></details>
 {rotationLimited&&<p role="status" data-testid="elbow-detector-limit">Requested {requested.rotation}°. Rotation stops at {rotation}° for this bend so the arm stays above the detector. This is a limit of the model, not a clinical angle.</p>}
 {limits&&!limits.clearsAtNeutral&&<p role="alert">This bend does not clear the detector. Adjust elbow flexion before exposing.</p>}
 {!exposed&&<AnatomyDisplay opacity={skinOpacity} onOpacity={setSkinOpacity} sliderLabel="Elbow skin opacity"/>}
 <div className="stage-actions"><button onClick={()=>setExposed(false)}>Position</button></div>
 {exposed&&mode==='manual'&&!usedAid&&reviewed&&<details><summary>Compare with clinical reference</summary><ExposureReferenceLibrary key={position.id} initialId={position.id} mode="review"/></details>}
 {showAOI&&<details><summary>Positioning guidance</summary><ul>{position.patientInstructions.map((s,i)=><li key={i}>{s}</li>)}</ul></details>}
 <small>Source: <a href="https://github.com/lucgrn3/anatomy-models">Anatomy 3D models / Data Value Consulting</a>, CC BY-SA 4.0. <a href="/anatomy/radregistry-source/SOURCE.txt">Attribution</a> · <a href="/anatomy/radregistry-source/credits.json">Per-structure credits</a> · <a href="/anatomy/radregistry-source/LICENSE">Licence</a>.</small>
 </div><div><TechniqueConsole doseField={settings.field} doseResult={result} showDetectorReadout={mode==='preset'||usedAid||reviewed} mode={mode} position={position} kvp={settings.kVp} mas={settings.mAs} sid={settings.sidCm??position.exposure.sidCm} grid={settings.detector?.grid??false} onGrid={v=>update({detector:{...settings.detector!,grid:v}})} onSid={v=>update({sidCm:v})} onKvp={v=>update({kVp:v})} onMas={v=>update({mAs:v})} onExpose={()=>{if(!posed||!collimationOpen(settings.field))return;setLastCorrection(null);setReviewed(false);if(mode==='preset')setUsedAid(true);setSettings(s=>({...s,detector:{...s.detector!,seed:(s.detector?.seed??1)+1}}));setExposed(true)}} unavailable={!!error} ready={!!posed&&!error} exposed={exposed} onAccept={onAccept} onRepeat={()=>setExposed(false)} exposeLabel="Expose skeletal model"/></div></div></section>;
}
