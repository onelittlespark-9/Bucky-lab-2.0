import {useEffect,useId,useRef,useState,type ReactNode} from 'react';
import {ADAPTED_SHOULDER_TITLE,initialShoulderSetup,referenceShoulderSetup,shoulderGeometry,SHOULDER_CHAIR,SHOULDER_DETECTOR,type RoomPoint,type ShoulderGeometry,type ShoulderSetup,type ShoulderPosture,type ShoulderSide} from '../core/adapted-shoulder';
import './AdaptedHipSetup.css';
import './AdaptedShoulderSetup.css';

const colours={tube:'#ffda8b',bucky:'#8ad9ff',patient:'#b5ded0',joint:'#ffadac'};
const num=(n:number)=>Number.isFinite(n)?n.toFixed(1)+' mm':'—';
function Figure({title,name,children,viewBox}: {title:string;name:string;children:ReactNode;viewBox:string}){
 return <figure><figcaption>{title}</figcaption><svg role="img" aria-label={name} viewBox={viewBox}>{children}</svg></figure>;
}
function Diagrams({g,caudal}: {g:ShoulderGeometry;caudal:number}){
 const {body,target,far,source,receiver,impact,rotation,hits,footprint}=g,w=SHOULDER_DETECTOR.width,h=SHOULDER_DETECTOR.height;
 const project=(p:RoomPoint)=>[p[2],-p[1]] as const;
 const [tz,ty]=project(source),[jz,jy]=project(target),[bz,by]=project(receiver),[,iy]=project(impact??receiver);
 const [patientZ,patientY]=project(body),seated=g.seatHeight!==null,seatY=-(g.seatHeight??0);
 const aperture=useId();
 return <div className="adapted-hip-grid garth-figures">
  <Figure title="Side · Beam angle and Bucky height" name="Side view showing the angled ray and the vertical Bucky" viewBox="-115 -2360 935 2440">
   <line x1="-60" y1="0" x2="805" y2="0" stroke="#8197a6" strokeWidth="6"/>
   {seated&&<g data-testid="garth-chair" stroke="#a4afbc" strokeWidth="16">
    <line data-testid="garth-seat" x1={patientZ-88} x2={patientZ+152} y1={seatY} y2={seatY}/>
    <path d={`M${patientZ-54} ${seatY} V0 M${patientZ+111} ${seatY} V0`}/>
   </g>}
   <path d={seated?`M${patientZ} ${patientY} V${seatY-40} H${patientZ+152} V-34`:`M${patientZ} ${patientY} V-40`} stroke={colours.patient} strokeWidth="86" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
   <circle cx={patientZ+8} cy={patientY-144} r="65" fill={colours.patient}/>
   <line data-testid="garth-bucky-plane" x1={bz} x2={bz} y1={by-h/2} y2={by+h/2} stroke={colours.bucky} strokeWidth="21"/>
   <line x1={tz-255} y1={ty} x2={tz} y2={ty} stroke="#8197a6" strokeWidth="5" strokeDasharray="17 12"/>
   <text x={tz-145} y={ty-45} textAnchor="middle" fill={colours.tube} fontSize="48">{caudal}° caudal</text>
   {impact&&<line data-testid="garth-ray-side" x1={tz} y1={ty} x2={0} y2={iy} stroke={colours.tube} strokeWidth="9" strokeDasharray="25 14"/>}
   <circle cx={tz} cy={ty} r="34" fill={colours.tube}/>
   <circle data-testid="garth-side-joint" cx={jz} cy={jy} r="25" fill={colours.joint} stroke="#322b2d" strokeWidth="6"/>
  </Figure>
  <Figure title="From above · Posterior obliquity" name="Overhead view of the shoulders, examined joint and detector plane" viewBox="-490 -625 980 780">
   <line x1="-450" y1="0" x2="450" y2="0" stroke="#5b7485" strokeWidth="8"/>
   <line x1={receiver[0]-w/2} y1="0" x2={receiver[0]+w/2} y2="0" stroke={colours.bucky} strokeWidth="16"/>
   <ellipse cx={body[0]} cy={-body[2]} rx="165" ry="76" transform={`rotate(${rotation} ${body[0]} ${-body[2]})`} fill={colours.patient}/>
   <line x1={target[0]} y1={-target[2]} x2={far[0]} y2={-far[2]} stroke="#186a53" strokeWidth="10" strokeDasharray="22 14"/>
   <line x1={source[0]} y1="-555" x2={source[0]} y2="0" stroke={colours.tube} strokeWidth="7" strokeDasharray="19 12"/>
   <circle data-testid="garth-plan-joint" cx={target[0]} cy={-target[2]} r="23" fill={colours.joint} stroke="#322b2d" strokeWidth="5"/>
   <text x="0" y="-568" fill="#e6f0fb" textAnchor="middle" fontSize="40">Anterior / tube</text>
   <text x="0" y="103" fill="#e6f0fb" textAnchor="middle" fontSize="40">Posterior / upright Bucky</text>
  </Figure>
  <Figure title="Bucky face · Ray and joint coverage" name="Detector, centre cross, ray landing point and projected modelled joint bounds" viewBox={`-${w/2+18} -${h/2+18} ${w+36} ${h+36}`}>
   <rect x={-w/2} y={-h/2} width={w} height={h} fill="#20384d" stroke={colours.bucky} strokeWidth="2"/>
   <defs><clipPath id={aperture}><rect x={-w/2} y={-h/2} width={w} height={h}/></clipPath></defs>
   {footprint&&footprint.coverage!=='outside'&&<rect data-testid="garth-joint-footprint" x={footprint.x} y={-footprint.y-footprint.height} width={footprint.width} height={footprint.height} clipPath={`url(#${aperture})`} fill={colours.joint} fillOpacity=".17" stroke={colours.joint} strokeWidth="2" strokeDasharray="6 4"/>}
   <path d="M-13 0H13 M0 -13V13" stroke="#ecf7ff" strokeWidth="2"/>
   {impact&&hits&&<circle data-testid="garth-landing" cx={impact[0]-receiver[0]} cy={receiver[1]-impact[1]} r="7" fill={colours.tube}/>}
   {!hits&&<text x="0" y="56" fill={colours.tube} textAnchor="middle" fontSize="14">Beam misses detector</text>}
  </Figure>
 </div>;
}
type Field=[keyof ShoulderSetup,string,number,number,number,string];
const fields:Record<'Patient'|'Tube'|'Bucky',Field[]>={
 Patient:[['obliquity','Posterior obliquity',0,65,1,'°'],['patientX','Patient left / right',-130,130,1,'mm'],['bodyDepth','Patient distance from Bucky',95,300,1,'mm']],
 Tube:[['caudal','Tube caudal angle',0,65,1,'°'],['tubeX','Tube left / right',-290,290,1,'mm'],['tubeY','Tube height',1050,2260,1,'mm']],
 Bucky:[['buckyX','Bucky left / right',-265,265,1,'mm'],['buckyY','Bucky height',780,1560,1,'mm']],
};
export function AdaptedShoulderSetup({onBack,onAxillary}:{onBack:()=>void;onAxillary:()=>void}){
 const [side,setSide]=useState<ShoulderSide>('Left'),[posture,setPosture]=useState<ShoulderPosture>('Standing');
 const [settings,setSettings]=useState(initialShoulderSetup),[tab,setTab]=useState<keyof typeof fields>('Patient');
 const heading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{heading.current?.focus();window.scrollTo(0,0);},[]);
 const g=shoulderGeometry(settings,side,posture);
 const seatField:Field=['seatHeight','Backless chair height',SHOULDER_CHAIR.minMm,SHOULDER_CHAIR.maxMm,1,'mm'];
 const activeFields=tab==='Patient'&&posture==='Seated'?[...fields.Patient,seatField]:fields[tab];
 return <section className="learning-hub adapted-hip garth" data-testid="garth-workspace">
  <button type="button" onClick={onBack}>← Change examination</button>
  <p className="eyebrow">ADAPTED VIEWS · POSITIONING ONLY</p>
  <h1 ref={heading} tabIndex={-1}>{ADAPTED_SHOULDER_TITLE}</h1>
  <p className="page-intro">Centre the glenohumeral joint with the examined shoulder nearest the upright Bucky. The tube angles down; the Bucky stays vertical.</p>
  <p className="adapted-hip-note" data-testid="garth-limit">This geometry exercise is not a true axial shoulder view. The patient shown is a schematic. Exposure and image credit are unavailable until the actual anatomy and image are validated.</p>
  <div className="adapted-hip-bar">
   <div role="group" aria-label="Examined side">{(['Left','Right'] as const).map(s=><button key={s} aria-pressed={side===s} onClick={()=>setSide(s)}>{s} shoulder</button>)}</div>
   <div role="group" aria-label="Patient posture">{(['Standing','Seated'] as const).map(p=><button key={p} aria-pressed={posture===p} onClick={()=>setPosture(p)}>{p==='Seated'?'Seated on backless chair':p}</button>)}</div>
  </div>
  <div className="adapted-hip-controls">
   <fieldset><legend>Adjust the room</legend>
    <div role="group" aria-label="Equipment or patient">{(Object.keys(fields) as (keyof typeof fields)[]).map(t=><button key={t} aria-pressed={tab===t} onClick={()=>setTab(t)}>{t}</button>)}
    <button onClick={()=>setSettings(referenceShoulderSetup(side,posture,settings.seatHeight))}>Show aligned geometry</button></div>
    {activeFields.map(([id,label,min,max,step,unit])=><label key={id}><span>{label}</span><output aria-hidden="true">{Math.round(settings[id])} {unit}</output><input aria-label={label} type="range" min={min} max={max} step={step} value={Math.round(settings[id])} onChange={e=>setSettings(s=>({...s,[id]:Number(e.target.value)}))}/></label>)}
   </fieldset>
  </div>
  {posture==='Seated'&&tab==='Patient'&&<p className="subtle">Changing chair height raises or lowers the seated shoulder. It does not move the tube or Bucky.</p>}
  <p data-testid="garth-geometry-status" role="status">{g.aligned?'Geometry aligned for this exercise.':g.posterior<0?'The patient outline crosses the Bucky plane. Move the patient forward.':'Adjust patient angle, joint centring and Bucky height.'}</p>
  <dl className="adapted-hip-readouts"><div><dt>Beam miss at joint</dt><dd data-testid="garth-target-miss">{num(g.beamMiss)}</dd></div><div><dt>Beam miss at Bucky centre</dt><dd data-testid="garth-bucky-miss">{num(g.detectorMiss)}</dd></div><div><dt>Nearest patient-to-Bucky gap</dt><dd>{num(g.posterior)}</dd></div></dl>
  <p data-testid="garth-joint-coverage" data-coverage={g.footprint?.coverage??'unavailable'}>
   {g.footprint?.coverage==='fits'?'The modelled joint bounds fit on the Bucky.':
    g.footprint?.coverage==='clipped'?`The Bucky clips the modelled joint bounds at the ${g.footprint.edges.join(' and ')} edge. Re-centre the Bucky, then recheck the beam.`:
    g.footprint?.coverage==='outside'?'The modelled joint bounds are off the Bucky. Adjust its position and recheck beam centring.':
    'Joint coverage is unavailable when the modelled joint crosses the receptor plane.'}
   {g.hits&&g.footprint&&g.footprint.coverage!=='fits'&&' The centre ray still lands on the Bucky.'}
  </p>
  <Diagrams g={g} caudal={settings.caudal}/>
  <p className="garth-key"><span>Coral: modelled joint / dashed projected bounds</span><span>Gold: central ray</span><span>Blue: upright Bucky</span></p>
  <p><button type="button" onClick={onAxillary}>Compare with the supine axillary setup</button></p>
  <p><a href="https://pubmed.ncbi.nlm.nih.gov/3495969/" target="_blank" rel="noreferrer">Reference: apical oblique shoulder geometry</a></p>
 </section>;
}
