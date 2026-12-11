import {useEffect,useRef,useState} from 'react';
import {initialTiltedShoulder,SEATED_TILTED_SHOULDER_TITLE,tiltedShoulderGeometry,TILTED_PANEL,workedTiltedShoulder,type TiltedShoulderSetup} from '../core/seated-tilted-shoulder';
import './AdaptedHipSetup.css';

const rows={
 Patient:[['seat','Backless chair height',380,540,'mm'],['depth','Patient depth in the room',115,270,'mm']],
 Tube:[['caudal','Tube caudal angle',0,65,'°'],['tubeY','Tube height',1250,2050,'mm']],
 Receptor:[['pitch','Receptor tilt',0,65,'°'],['receptorY','Receptor centre height',650,1300,'mm']],
} as const satisfies Record<string,readonly (readonly [keyof TiltedShoulderSetup,string,number,number,string])[]>;
const mm=(n:number|null)=>n===null?'Not reached':Math.abs(n).toFixed(1)+' mm';
export function SeatedTiltedShoulder({onBack}:{onBack:()=>void}){
 const [s,set]=useState(initialTiltedShoulder),[tab,setTab]=useState<keyof typeof rows>('Tube');
 const heading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{heading.current?.focus();window.scrollTo(0,0);},[]);
 const g=tiltedShoulderGeometry(s),{top,bottom,tube,impact,target,torso}=g;
 const {width:w,height:h}=TILTED_PANEL;
 return <section className="learning-hub adapted-hip" data-testid="tilted-shoulder-workspace">
  <button type="button" onClick={onBack}>← Change examination</button>
  <p className="eyebrow">ADAPTED VIEWS · POSITIONING ONLY</p>
  <h1 ref={heading} tabIndex={-1}>{SEATED_TILTED_SHOULDER_TITLE}</h1>
  <p>Angle the tube and the receptor independently. Check three different things: whether the beam crosses the shoulder joint, where it lands on the receptor, and how directly it strikes the receptor face.</p>
  <p className="adapted-hip-note">Side-view geometry only. This is not the upright Garth exercise, a true axial projection, or a clinical instruction. No X-ray or practice credit is available.</p>
  <div className="adapted-hip-controls">
   <fieldset><legend>Adjust the seated setup</legend>
    <div role="group" aria-label="Patient and equipment">{(Object.keys(rows) as (keyof typeof rows)[]).map(t=><button type="button" key={t} aria-pressed={tab===t} onClick={()=>setTab(t)}>{t}</button>)}</div>
    {rows[tab].map(([key,label,min,max,unit])=><label key={key}><span>{label}</span><output aria-hidden="true">{s[key]} {unit}</output>
     <input aria-label={label} type="range" min={min} max={max} value={s[key]} onChange={e=>set(v=>({...v,[key]:Number(e.target.value)}))}/></label>)}
   </fieldset>
   <button type="button" onClick={()=>set(workedTiltedShoulder(s.seat,s.depth))}>Show the 45° geometry example</button>
  </div>
  <dl className="adapted-hip-readouts">
   <div><dt>Central ray to shoulder joint</dt><dd data-testid="tilted-joint-miss">{mm(g.jointMiss)}</dd></div>
   <div><dt>Landing point to receptor centre</dt><dd data-testid="tilted-panel-miss">{mm(g.landing)}</dd></div>
   <div><dt>Beam angle from perpendicular to receptor</dt><dd data-testid="tilted-incidence">{g.incidence.toFixed(1)}°</dd></div>
  </dl>
  <p role="status" data-testid="tilted-status">{g.crossesTorso?'The panel crosses the model torso. Move the patient farther from the panel.':!g.throughPanel?'The central ray misses the finite receptor.':'The central ray lands on the receptor. Check the shoulder and angle separately.'}</p>
  <div className="adapted-hip-grid">
   <figure className="adapted-hip-plan"><figcaption>Side view · Chair, shoulder, beam and receptor</figcaption>
    <svg viewBox="-160 -2200 1000 2250" role="img" aria-label="Side view of seated shoulder and tilting receptor">
     <line x1="-135" x2="800" y1="0" y2="0" stroke="#8098aa" strokeWidth="7"/>
     <path d={`M ${target.z-76} ${-s.seat} h 228 M ${target.z-45} ${-s.seat} V 0 M ${target.z+120} ${-s.seat} V 0`} stroke="#99a9b9" strokeWidth="16" fill="none"/>
     <rect x={torso.near} y={-torso.high} width={torso.far-torso.near} height={torso.high-torso.low} rx="25" fill="#b5ded0"/>
     <path d={`M ${target.z} ${-s.seat-32} h 143 V -38`} stroke="#b5ded0" strokeWidth="55" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
     <circle cx={target.z} cy={-target.y-145} r="63" fill="#b5ded0"/>
     <line data-testid="tilted-panel-side" x1={top.z} y1={-top.y} x2={bottom.z} y2={-bottom.y} stroke={g.crossesTorso?'#ffadac':'#8ad9ff'} strokeWidth="24"/>
     {impact&&<line data-testid="tilted-beam" x1={tube.z} y1={-tube.y} x2={impact.z} y2={-impact.y} stroke="#ffda8b" strokeWidth="9" strokeDasharray="23 16"/>}
     <rect x={tube.z-38} y={-tube.y-28} width="76" height="56" rx="8" fill="#ffda8b" transform={`rotate(${-s.caudal} ${tube.z} ${-tube.y})`}/>
     <circle data-testid="tilted-joint" cx={target.z} cy={-target.y} r="27" fill="#ffadac" stroke="#322b2d" strokeWidth="5"/>
    </svg>
   </figure>
   <figure className="adapted-hip-plan"><figcaption>Receptor face · Where the central ray lands</figcaption>
    <svg viewBox={`-${w/2+16} -${h/2+16} ${w+32} ${h+32}`} role="img" aria-label="Receptor-local beam landing point">
     <rect x={-w/2} y={-h/2} width={w} height={h} fill="#20384d" stroke="#8ad9ff" strokeWidth="2"/>
     <path d="M-13 0H13 M0 -13V13" stroke="#ecf7ff" strokeWidth="2"/>
     {g.throughPanel&&g.landing!==null&&<circle data-testid="tilted-landing" cx="0" cy={-g.landing} r="7" fill="#ffda8b"/>}
     {!g.throughPanel&&<text x="0" y="65" fill="#ffda8b" textAnchor="middle" fontSize="14">Beam misses detector</text>}
    </svg>
   </figure>
  </div>
  <p className="subtle">The receptor tilts about its centre. If the ray already passes through that centre, changing receptor tilt alone changes the angle of incidence, not joint centring. The diagram checks the drawn torso only, not equipment or patient safety.</p>
 </section>;
}
