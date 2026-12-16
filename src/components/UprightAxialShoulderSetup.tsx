import {useEffect,useRef,useState} from 'react';
import {startingUprightAxial,uprightAxialGeometry,workedUprightAxial,UPRIGHT_AXIAL_PANEL,UPRIGHT_AXIAL_SOURCE,UPRIGHT_AXIAL_TITLE,type UprightAxialSetup} from '../core/upright-axial-shoulder';
import './AdaptedHipSetup.css';
import './AdaptedShoulderSetup.css';

const mm=(n:number)=>n.toFixed(1)+' mm';
const inputs:[keyof UprightAxialSetup,string,number,number,string][]=[
 ['leanDeg','Forward trunk lean',0,70,'°'],['stanceGap','Pelvis distance from detector',80,300,'mm'],
 ['tubeHeight','Tube height',950,1550,'mm'],['receptorHeight','Detector height',950,1550,'mm'],
 ['sourceDistance','Tube-to-detector distance',1500,2350,'mm'],
];
export function UprightAxialShoulderSetup({onBack,onGarth,onSupine}:{onBack:()=>void;onGarth:()=>void;onSupine:()=>void}){
 const [s,set]=useState(startingUprightAxial),head=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{head.current?.focus();window.scrollTo(0,0);},[]);
 const g=uprightAxialGeometry(s),P=UPRIGHT_AXIAL_PANEL/2,a=s.leanDeg*Math.PI/180;
 const headZ=g.shoulderZ+135*Math.sin(a),headY=g.shoulderY+135*Math.cos(a);
 const handZ=(g.shoulderZ+s.stanceGap)/2+90,handY=(g.shoulderY+g.pelvisY)/2-75;
 const scaledDisc=50*(g.magnification??1);
 return <section className="sim-workspace adapted-hip garth" data-testid="upright-axial-workspace">
  <button type="button" onClick={onBack}>← Change examination</button>
  <p className="eyebrow">ADAPTED VIEWS · POSITIONING ONLY</p>
  <h1 tabIndex={-1} ref={head}>{UPRIGHT_AXIAL_TITLE}</h1>
  <p>The patient stands and leans forward, keeping the examined arm close to the body. In the published example the head is tilted away from the examined shoulder. The detector stays vertical.</p>
  <p className="adapted-hip-note" data-testid="upright-axial-limit">Schematic, not a clinical positioning protocol. The horizontal line is the modelled beam, not a prescribed tube angle. No arm articulation, radiograph or practice credit.</p>
  <div className="adapted-hip-bar"><button type="button" onClick={()=>set(workedUprightAxial())}>Show aligned forward-lean setup</button><button type="button" onClick={()=>set(startingUprightAxial)}>Reset setup</button></div>
  <div className="adapted-hip-grid">
   <figure className="axillary-diagram"><figcaption>Side view · Trunk, beam and vertical detector</figcaption>
    <svg role="img" aria-label="Side elevation showing the patient leaning forward away from a vertical detector and the beam directed through the shoulder" viewBox="-125 -1740 2560 1810">
     <line x1="-90" x2="2390" y1="0" y2="0" stroke="#607a90" strokeWidth="8"/>
     <line x1="0" x2="0" y1="-1660" y2="-530" stroke="#45677f" strokeWidth="16"/>
     <line data-testid="upright-axial-panel" x1="0" x2="0" y1={-s.receptorHeight-P} y2={-s.receptorHeight+P} stroke="#8ad9ff" strokeWidth="34"/>
     <path d={`M ${s.stanceGap} -55 V-${g.pelvisY} L ${g.shoulderZ} -${g.shoulderY}`} fill="none" stroke="#b5ded0" strokeWidth="134" strokeLinecap="round" strokeLinejoin="round"/>
     <line x1={g.shoulderZ} x2={headZ} y1={-g.shoulderY} y2={-headY} stroke="#b5ded0" strokeWidth="66"/>
     <circle cx={headZ} cy={-headY} r="63" fill="#b5ded0"/>
     <path d={`M${g.shoulderZ} -${g.shoulderY} L${handZ+65} -${handY-35} L${handZ} -${handY}`} fill="none" stroke="#67998e" strokeWidth="41" strokeLinecap="round"/>
     <line data-testid="upright-axial-ray" x1={s.sourceDistance} x2={0} y1={-s.tubeHeight} y2={-s.tubeHeight} stroke="#ffda8b" strokeWidth="11" strokeDasharray="25 18"/>
     <circle data-testid="upright-axial-joint" cx={g.shoulderZ} cy={-g.shoulderY} r="28" fill="#ffadac" stroke="#362932" strokeWidth="8"/>
     <circle cx={s.sourceDistance} cy={-s.tubeHeight} r="38" fill="#ffda8b"/>
     {g.hits&&<circle data-testid="upright-axial-hit" cx="0" cy={-s.tubeHeight} r="16" fill="#ffda8b"/>}
    </svg>
    <small>Coral: joint target. Gold: tube and central ray. Blue: vertical detector.</small>
   </figure>
   <div className="adapted-hip-controls">
    <fieldset><legend>Adjust the setup</legend>{inputs.map(([key,name,min,max,unit])=>
     <label key={key}><span>{name}</span><output>{Math.round(s[key])}{unit==='°'?'°':' '+unit}</output><input type="range" aria-label={name} min={min} max={max} step="1" value={Math.round(s[key])} onChange={e=>set(v=>({...v,[key]:+e.target.value}))}/></label>)}</fieldset>
    <p role="status" data-testid="upright-axial-status">{g.aligned?'The modelled forward-lean setup is aligned.':!g.hits?'The central ray misses the detector.':'Check the forward lean, tube height and detector height.'}</p>
    <dl className="adapted-hip-readouts"><div><dt>Beam miss at joint</dt><dd data-testid="upright-axial-joint-miss">{mm(g.beamMiss)}</dd></div>
     <div><dt>Beam miss at detector centre</dt><dd data-testid="upright-axial-panel-miss">{mm(g.receptorMiss)}</dd></div>
     <div><dt>Joint-to-detector distance</dt><dd>{mm(g.shoulderZ)}</dd></div></dl>
   </div>
  </div>
  {g.magnification!==null&&<figure className="upright-scale-figure"><figcaption>Why a gap matters · Modelled magnification</figcaption>
   <svg viewBox="0 0 300 134" role="img" aria-label="Two circles compare the same object before and after geometric magnification">
    <circle cx="65" cy="55" r="25" fill="#b5ded0"/><circle data-testid="upright-projected-disc" cx="226" cy="55" r={scaledDisc/2} fill="#8ad9ff"/>
    <text textAnchor="middle" x="65" y="125" fill="#fff" fontSize="13">50 mm object</text><text textAnchor="middle" x="226" y="125" fill="#fff" fontSize="13">{mm(scaledDisc)} projected</text>
   </svg>
   <p>A fixed-size object appears larger as it moves away from the detector. Model scale at the shoulder plane: <strong data-testid="upright-magnification">{g.magnification.toFixed(2)}×</strong>. This is geometric, not a radiograph or a patient measurement.</p>
  </figure>}
  <div className="adapted-hip-bar"><button type="button" onClick={onGarth}>Compare with Garth</button><button type="button" onClick={onSupine}>Compare with the supine axillary setup</button></div>
  <p><a href={UPRIGHT_AXIAL_SOURCE} target="_blank" rel="noreferrer">Vargas-Lara et al. · Published method and examples</a></p>
 </section>;
}
