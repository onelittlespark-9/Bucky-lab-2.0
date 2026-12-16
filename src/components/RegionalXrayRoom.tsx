import {useState,type ReactNode} from 'react';
import {collimationOpen} from '../core/manual-exposure';
import {roomBeam,type RoomGeometry} from '../core/room-geometry';
import './RegionalXrayRoom.css';
import {XrayRoom3D} from './XrayRoom3D';
import type {RoomAnatomy} from '../core/room-anatomy';
type Props={region:string;projection:string;geometry:RoomGeometry;children:(light:boolean)=>ReactNode;onAngle:(value:number)=>void;onSid?:(value:number)=>void;lockSid?:boolean;available:boolean;anatomy?:RoomAnatomy|null;fitAnatomy?:boolean;fullPatientSurface?:boolean;sourceContext?:boolean;exposed?:boolean;clinicalFrontal?:boolean;imageSideLabel?:string};
export function RegionalXrayRoom({region,projection,geometry:g,children,onAngle,onSid,lockSid=false,available,anatomy,fitAnatomy=false,fullPatientSurface=false,sourceContext=false,exposed=false,clinicalFrontal=false,imageSideLabel}:Props){
 const [light,setLight]=useState(true),[tube,setTube]=useState(true),[mode,setMode]=useState<'room'|'eye'|'3d'>('3d');
 const [eyeOpen,setEyeOpen]=useState(true);
 const fieldOpen=collimationOpen(g.field),lamp=light&&available&&fieldOpen;
 const beam=roomBeam(g),vertical=g.beam==='vertical';
 // Side elevation is scaled to fit; the receptor-plane view beneath it retains the actual aspect ratio.
 const scale=Math.min(108/Math.max(1,g.sidMm),105/Math.max(g.detectorHeightMm,Math.abs(beam.sourceOffsetMm)*2));
 const detectorY=154,sourceY=detectorY-g.sidMm*scale,sourceX=180+beam.sourceOffsetMm*scale;
 const low=180-g.detectorHeightMm*scale/2,high=180+g.detectorHeightMm*scale/2;
 const first=180+beam.fieldTopMm*scale,last=180+beam.fieldBottomMm*scale;
 const fieldCentre=180+beam.fieldCentreMm*scale;
 const parallelOffset=beam.sourceOffsetMm*scale;
 const lightPath=g.parallel?`M ${first+parallelOffset} ${sourceY} L ${first} ${detectorY} L ${last} ${detectorY} L ${last+parallelOffset} ${sourceY} Z`:`M ${sourceX} ${sourceY} L ${first} ${detectorY} L ${last} ${detectorY} Z`;
 // Rotate around the centre of the equipment drawing for upright room orientation.
 const transform=vertical?'':'rotate(-90 180 92)';
 const angle=Math.atan2(180-sourceX,detectorY-sourceY)*180/Math.PI;
 return <section className="regional-xray-room" aria-label={region+' X-ray room'} data-testid="regional-xray-room" data-beam={g.beam} data-collimation={fieldOpen?'open':'closed'}>
  <div className="room-toolbar"><div><span className="room-kicker">RADIOGRAPHY ROOM</span><strong>{region} · {projection}</strong></div><span className="room-state">{vertical?'Tabletop':'Upright Bucky'}</span></div>
  <div className="room-toolbar room-view-controls">
   <button type="button" aria-pressed={mode==='3d'} onClick={()=>setMode('3d')}>3D room</button>
   <button type="button" aria-pressed={mode==='room'} onClick={()=>{setMode('room');setEyeOpen(true)}}>Room + tube’s-eye</button>
   <button type="button" aria-pressed={mode==='eye'} onClick={()=>{setMode('eye');setEyeOpen(true)}}>Tube’s-eye only</button>
   <button type="button" aria-pressed={tube} onClick={()=>setTube(v=>!v)}>Tube {tube?'visible':'hidden'}</button>
   <button type="button" aria-pressed={light} onClick={()=>setLight(v=>!v)}>Light {light?'on':'off'}</button>
  </div>
  {mode==='3d'&&!exposed&&<XrayRoom3D fullPatientSurface={fullPatientSurface} context={sourceContext} fitAnatomy={fitAnatomy} geometry={g} anatomy={available?anatomy??null:null} light={lamp} tube={tube}/>}
  {mode==='room'&&!exposed&&<div className="room-equipment" data-testid="equipment-elevation">
   <svg viewBox="0 0 360 184" role="img" aria-label={(vertical?'Tabletop':'Upright')+' X-ray tube, detector and beam side elevation'}>
    <defs><linearGradient id="room-metal" x1="0" x2="1"><stop stopColor="#a5b4c3"/><stop offset="1" stopColor="#40556a"/></linearGradient></defs>
    <g transform={transform}>
      <rect x={low-24} y={detectorY+5} width={high-low+48} height="13" rx="3" fill="#52677a"/>
      <rect x={low} y={detectorY-2} width={high-low} height="7" rx="2" fill="#a5b4c3" stroke="#d5e1ec"/>
      <rect x={low-12} y={detectorY+18} width={high-low+24} height="7" rx="2" fill="#34465a"/>
      {lamp&&<g data-testid="room-light-rays"><path d={lightPath} fill="#e0f1ff" fillOpacity=".23" stroke="#f1f8ff" strokeOpacity=".9" strokeWidth="1"/><path d={`M ${g.parallel?fieldCentre+parallelOffset:sourceX} ${sourceY} L ${fieldCentre} ${detectorY}`} stroke="#e0f1ff" strokeDasharray="4 3" strokeWidth="1.5"/><path d={`M ${first} ${detectorY} H ${last}`} stroke="#f3f9ff" strokeWidth="3"/></g>}
      {tube&&<g data-testid="room-tube"><path d={`M ${sourceX} ${sourceY-26} V ${sourceY-49} H 180`} stroke="#60798e" strokeWidth="7" fill="none"/><g transform={`translate(${sourceX} ${sourceY}) rotate(${-angle})`}><rect x="-25" y="-30" width="50" height="25" rx="5" fill="url(#room-metal)" stroke="#d6e2ec"/><rect x="-16" y="-7" width="32" height="9" rx="2" fill="#273d50" stroke="#8198ad"/><rect x="-11" y="2" width="22" height="4" rx="1" fill={lamp?'#f3f9ff':'#415467'}/></g></g>}
    </g>
   </svg>
   <div className="room-equipment-caption"><span>{vertical?'Overhead tube → table receptor':'Horizontal tube → wall receptor'}</span><span>{g.parallel?'Parallel-beam pilot':'Divergent beam'} · schematic</span></div>
  </div>}
  <details className="room-eye-details" open={eyeOpen||exposed} onToggle={e=>{if(!exposed)setEyeOpen(e.currentTarget.open)}}><summary>{exposed?'Simulated radiograph':'Tube’s-eye positioning and collimation'}</summary><div className="room-eye-label"><span>{exposed&&clinicalFrontal?'CLINICAL VIEW':exposed?'DETECTOR IMAGE':'TUBE’S-EYE'} · {region.toUpperCase()} · {projection.toUpperCase()}{exposed&&imageSideLabel&&<> · <b aria-label="Selected hip, not an exposure marker">{imageSideLabel}</b></>}</span><span>{g.detectorWidthMm/10} × {g.detectorHeightMm/10} cm IR</span></div>
  <div className="room-regional-viewport" data-testid="tube-eye-viewport" id={!exposed?'collimation-controls':undefined} tabIndex={!exposed?-1:undefined}>{available&&<p className="collimation-assist" id="collimation-tip">{fieldOpen?'Drag inside the light field to move it in any direction. Drag an edge to resize.':'Drag the marks outwards to open the field. The corner opens both directions; the centre cross moves the field.'}</p>}{children(lamp)}</div></details>
  <div className="room-readouts"><span>SID <b>{g.sidMm/10} cm{g.parallel?' ref.':''}</b></span><span>CR <b>{region==='Foot'&&projection==='DP'&&g.tubeAngleDeg!==0?Math.abs(g.tubeAngleDeg)+'° '+(g.tubeAngleDeg<0?'heelward':'toeward'):g.tubeAngleDeg+'°'}</b></span><span>Field <b>{Math.round(beam.fieldWidthMm/10*10)/10} × {Math.round(beam.fieldHeightMm/10*10)/10} cm</b></span></div>
  <div className="room-geometry-controls"><label>Tube angle (°)<input aria-label="Room tube angle" type="range" min="-30" max="30" step="1" value={g.tubeAngleDeg} onChange={e=>onAngle(+e.target.value)}/></label>{onSid&&<label>Source-to-image distance (cm)<input aria-label="Room SID" disabled={lockSid} type="range" min="70" max="200" step="5" value={g.sidMm/10} onChange={e=>onSid(+e.target.value)}/></label>}</div>
  <small>Room and tube’s-eye use the same acquisition anatomy. Use Focus anatomy for close positioning. The equipment elevation is a schematic. The light field is registered to the detector-plane anatomy; turning the light off does not alter exposure collimation.</small>
 </section>;
}
