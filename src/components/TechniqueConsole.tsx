import {useEffect,useRef,useState} from 'react';
import type {RadiographicPosition} from '../core/radiographic-positions';
import './TechniqueConsole.css';
export function SimulatorCase({position,onBack,ready}:{position:RadiographicPosition;onBack:()=>void;ready:boolean}){
 return <div className="sim-case" data-testid="sim-case"><div className="sim-case-top"><span>IMAGE PRODUCTION</span><button onClick={onBack}>← Change examination</button></div><h1>Radiography <em>simulator</em></h1><div className="sim-case-detail"><span className="sim-tag">{ready?'READY':'CASE'}</span><strong>{position.region} · {position.projection}</strong><p>Average adult teaching case · {position.beam==='vertical'?'Tabletop':'Upright receptor'}</p><small>{position.patientInstructions[0]||'Position the selected anatomy, centre and collimate before exposure.'}</small></div></div>;
}
type Props={position:RadiographicPosition;kvp:number;mas:number;sid:number;grid:boolean;onKvp:(v:number)=>void;onMas:(v:number)=>void;onSid?:(v:number)=>void;onGrid?:(v:boolean)=>void;onExpose:()=>void;ready:boolean;busy?:boolean;exposeLabel?:string;exposed?:boolean;onRepeat?:()=>void;onAccept?:()=>void};
export function TechniqueConsole({position,kvp,mas,sid,grid,onKvp,onMas,onSid,onGrid,onExpose,ready,busy,exposeLabel='Expose',exposed=false,onRepeat,onAccept}:Props){
 const [ma,setMa]=useState(200),[accepted,setAccepted]=useState(false);
 const consoleRef=useRef<HTMLElement>(null);
 useEffect(()=>{if(!exposed)setAccepted(false)},[exposed]);
 const controls=[{name:'kVp',value:kvp,min:40,max:150,step:1,change:onKvp},{name:'mAs',value:mas,min:.5,max:40,step:.5,change:onMas}];
 return <section ref={consoleRef} className="sim-console" aria-label="Exposure technique console" data-testid="technique-console"><div className="sim-console-title">EXPOSURE TECHNIQUE <small>UK · cm</small></div>
 {controls.map(c=><div key={c.name} className="sim-factor"><label htmlFor={'sim-'+c.name}>{c.name}</label><button aria-label={'Decrease '+c.name} onClick={()=>c.change(Math.max(c.min,c.value-c.step))}>−</button><output>{Number(c.value.toFixed(1))}<small> {c.name}</small></output><button aria-label={'Increase '+c.name} onClick={()=>c.change(Math.min(c.max,c.value+c.step))}>+</button><input id={'sim-'+c.name} aria-label={'Technique '+c.name} type="range" min={c.min} max={c.max} step={c.step} value={c.value} onChange={e=>c.change(+e.target.value)}/></div>)}
 <div className="sim-options"><span>mA</span><div>{[100,200,300,400,500].map(v=><button key={v} aria-pressed={ma===v} onClick={()=>setMa(v)}>{v}</button>)}</div><small>Calculated exposure time <b>{(1000*mas/ma).toFixed(1)} ms</b> · mAs ÷ mA</small></div>
 <div className="sim-options"><span>SID (cm)</span><div>{[100,110,150,180].map(v=><button key={v} disabled={!onSid} aria-pressed={sid===v} onClick={()=>onSid?.(v)}>{v}</button>)}</div><small>{sid} cm · {onSid?'Acquisition distance':'Fixed model reference distance'}</small></div>
 <div className="sim-options"><span>Grid</span><div>{[false,true].map(v=><button key={String(v)} disabled={!onGrid} aria-pressed={grid===v} onClick={()=>onGrid?.(v)}>{v?'Grid in':'No grid'}</button>)}</div><small>{onGrid?'Simplified scatter and primary transmission model':'Grid not modelled for this anatomy engine'}</small></div>
 <small>Educational technique settings only. mA calculates time; motion and calibrated patient dose are not modelled.</small>
 <div className="exposure-dock" data-testid="exposure-dock" aria-label="Exposure controls">
  <div className="exposure-dock-info"><div><b>{kvp} kVp</b><b>{mas} mAs</b><span>{sid} cm · {grid?'Grid':'No grid'}</span></div><button type="button" className="exposure-settings-link" onClick={()=>consoleRef.current?.scrollIntoView({block:'start',behavior:'instant'})}>Technique settings</button></div>
  {exposed?<><div className="exposure-review-state" role="status">{accepted?'Image accepted for this session':'Exposure complete · review image'}</div><div className="exposure-dock-actions"><button type="button" onClick={()=>{setAccepted(false);onRepeat?.()}}>Repeat / reposition</button><button type="button" className="sim-expose" disabled={accepted} onClick={()=>{setAccepted(true);onAccept?.()}}>{accepted?'Accepted':'Accept image'}</button></div></>:<button type="button" className="sim-expose" data-testid="sim-expose" aria-label={exposeLabel} disabled={!ready||busy} onClick={()=>{setAccepted(false);onExpose()}}>{busy?'Exposing…':ready?'Expose':'Loading anatomy…'}</button>}
 </div>
 </section>;
}
