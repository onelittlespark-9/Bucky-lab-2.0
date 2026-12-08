import {useEffect,useRef,useState} from 'react';
import {AXILLARY_PANEL_WIDTH,AXILLARY_SHOULDER_TITLE,axillaryShoulderGeometry,initialAxillarySetup,workedAxillarySetup} from '../core/axillary-shoulder';
import type {ShoulderSide} from '../core/adapted-shoulder';
import './AdaptedHipSetup.css';
import './AdaptedShoulderSetup.css';

const mm=(x:number)=>x.toFixed(1)+' mm';
export function AxillaryShoulderSetup({onBack,onGarth}:{onBack:()=>void;onGarth:()=>void}){
 const [side,setSide]=useState<ShoulderSide>('Left'),[setup,setSetup]=useState(initialAxillarySetup);
 const heading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{heading.current?.focus();window.scrollTo(0,0);},[]);
 const g=axillaryShoulderGeometry(side,setup),s=side==='Left'?1:-1,t=g.receptor,hit=g.impact,P=AXILLARY_PANEL_WIDTH/2;
 return <section className="sim-workspace adapted-hip garth axillary-setup" data-testid="axillary-workspace">
  <button type="button" onClick={onBack}>← Change examination</button>
  <p className="eyebrow">ADAPTED VIEWS · POSITIONING ONLY</p>
  <h1 tabIndex={-1} ref={heading}>{AXILLARY_SHOULDER_TITLE}</h1>
  <p>Follow the beam from the axilla toward the head end of the table. The receptor is on the superior side of the shoulder. In the <button className="axillary-link" type="button" onClick={onGarth}>Garth exercise</button>, the beam instead angles caudally toward a Bucky behind the patient.</p>
  <p className="adapted-hip-note" data-testid="axillary-limit">This is a schematic of a supine inferosuperior axillary setup. The arm is drawn abducted, not articulated. The dimensions and angles describe this exercise only. Do not use them as a clinical protocol. No exposure or practice credit.</p>
  <div className="adapted-hip-bar">
   <div role="group" aria-label="Examined side">{(['Left','Right'] as const).map(v=><button key={v} type="button" aria-pressed={side===v} onClick={()=>setSide(v)}>{v} shoulder</button>)}</div>
   <button type="button" onClick={()=>setSetup(workedAxillarySetup())}>Show aligned axillary setup</button>
   <button type="button" onClick={()=>setSetup(initialAxillarySetup)}>Reset setup</button>
  </div>
  <div className="adapted-hip-grid">
   <figure className="axillary-diagram"><figcaption>Above the supine patient</figcaption>
    <svg viewBox="-490 -270 980 855" role="img" aria-label="Schematic of a supine patient, an abducted arm, a beam from the axilla toward the head, and a receptor above the examined shoulder">
     <rect x="-215" y="-240" width="430" height="775" rx="25" fill="#23394b"/>
     <path d="M-124 18 Q0 -64 124 18 L105 500 H-105Z" fill="#b5ded0"/>
     <circle cx="0" cy="-119" r="53" fill="#b5ded0"/>
     <path d={`M ${s*104} 3 L${g.joint[0]} 0 L${s*365} 6 L${s*411} -58`} fill="none" stroke="#b5ded0" strokeWidth="49" strokeLinecap="round"/>
     <text x="0" y="-201" textAnchor="middle" fill="#e7f1fa" fontSize="34">Head end</text>
     <text x="0" y="570" textAnchor="middle" fill="#e7f1fa" fontSize="34">Foot end</text>
     <line data-testid="axillary-receptor" x1={t[0]-P} x2={t[0]+P} y1={-t[1]} y2={-t[1]} stroke="#8ad9ff" strokeWidth="16"/>
     <line data-testid="axillary-ray" x1={g.source[0]} x2={hit[0]} y1={-g.source[1]} y2={-hit[1]} stroke="#ffda8b" strokeWidth="8" strokeDasharray="22 14"/>
     <circle cx={g.source[0]} cy={-g.source[1]} r="22" fill="#ffda8b"/>
     <circle data-testid="axillary-joint" cx={g.joint[0]} cy="0" r="17" fill="#ffadac" stroke="#39242a" strokeWidth="6"/>
     {g.hits&&<circle data-testid="axillary-landing" cx={hit[0]} cy={-hit[1]} r="10" fill="#ffda8b" stroke="#392a16" strokeWidth="4"/>}
    </svg>
    <small>Gold: tube and beam. Coral: joint target. Blue: receptor.</small>
   </figure>
   <div className="adapted-hip-controls">
    <fieldset><legend>Adjust the beam and receptor</legend>
     <label><span>Tube angle toward the trunk</span><output>{setup.medialAngleDeg.toFixed(1)}°</output><input type="range" min="0" max="45" step=".5" value={setup.medialAngleDeg} aria-label="Axillary tube angle toward the trunk" onChange={e=>setSetup(v=>({...v,medialAngleDeg:+e.target.value}))}/></label>
     <label><span>Receptor side-to-side position</span><output>{mm(setup.receptorOffset)}</output><input type="range" min="-120" max="120" step="1" value={setup.receptorOffset} aria-label="Axillary receptor side-to-side position" onChange={e=>setSetup(v=>({...v,receptorOffset:+e.target.value}))}/></label>
    </fieldset>
    <p data-testid="axillary-status" role="status">{g.aligned?'Beam crosses the joint target and reaches the receptor centre.':!g.hits?'The beam misses the receptor. Check the beam at the joint first.':'Align the beam with the joint target, then centre the receptor.'}</p>
    <dl className="adapted-hip-readouts">
     <div><dt>Lateral miss at joint</dt><dd data-testid="axillary-joint-miss">{mm(g.jointMiss)}</dd></div>
     <div><dt>Miss at receptor centre</dt><dd data-testid="axillary-receptor-miss">{mm(g.detectorMiss)}</dd></div>
    </dl>
   </div>
  </div>
  <p><small><a href="https://orthop.washington.edu/patient-care/articles/shoulder/clinical-presentation-of-glenohumeral-instability.html" target="_blank" rel="noreferrer">Lawrence axillary positioning reference</a> · <a href="https://pubmed.ncbi.nlm.nih.gov/3495969/" target="_blank" rel="noreferrer">Garth apical oblique study</a></small></p>
 </section>;
}
