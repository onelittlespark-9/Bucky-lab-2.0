import {AnatomyDisplay,POSITIONING_SKIN_OPACITY} from './AnatomyDisplay';
import {useEffect,useMemo,useRef,useState} from 'react';
import {loadRegionalMesh,type RegionalMesh} from '../core/regional-mesh';
import {renderRoomSurface} from '../core/room-surface-projection';
import {hipOpticalFrame,renderHipDetector,type HipOpticalBuffers} from '../core/adapted-hip-optics';
import {ADAPTED_HIP_TITLE,DETECTOR,detectorLocal,hipLandmarks,initialHipSetup,referenceHipSetup,setupGeometry,
 hipBeamPath,hipDeckCoverage,oppositeHipFemur,TROLLEY_DECK,type HipBeamPath,type HipGeometry,type HipLandmarks,type HipSetup,type Side,type V} from '../core/adapted-hip';
import {hipOppositeFemurCoverage} from '../core/adapted-hip-femur';
import './AdaptedHipSetup.css';

const point=(p:V)=>p[0]+','+-p[2];
const metric=(n:number,unit:string)=>Number.isFinite(n)?n.toFixed(1)+' '+unit:'No hit';
const groups=[
 {name:'Trolley',fields:[
  ['x','Trolley lateral position','mm',-180,180],['z','Trolley head-to-foot position','mm',-220,220],
  ['height','Trolley deck height','mm',650,1000],['yaw','Trolley angle','°',-35,35]]},
 {name:'Tube',fields:[
  ['tubeY','Tube height','mm',650,1250],['tubeZ','Tube head-to-foot position','mm',-950,950],
  ['tubeYaw','Tube angle in plan','°',-65,65]]},
 {name:'Detector',fields:[
  ['receiverX','Detector lateral distance','mm',205,500],['receiverY','Detector height','mm',650,1250],
  ['receiverZ','Detector head-to-foot position','mm',-950,950],['receiverYaw','Detector angle in plan','°',-65,65]]},
] as const;

function Plan({g,setup,image,path}:{g:HipGeometry;setup:HipSetup;image:string;path:HipBeamPath}){
 const edge=(sign:number):V=>g.centre.map((v,i)=>v+g.horizontal[i]*sign*DETECTOR.width/2) as V;
 const end:V=g.impact??g.source.map((v,i)=>v+g.ray[i]*1350) as V;
 return <svg viewBox="-900 -1100 1800 2200" role="img" aria-label="Overhead positioning diagram with live trolley, patient, horizontal beam and upright detector" data-testid="cross-table-plan">
  <defs><pattern id="hip-room-grid" width="100" height="100" patternUnits="userSpaceOnUse"><path d="M 0 100 V 0 H 100" fill="none" stroke="#2d4256" strokeWidth="3"/></pattern></defs>
  <rect x="-900" y="-1100" width="1800" height="2200" fill="#132232"/>
  <rect x="-900" y="-1100" width="1800" height="2200" fill="url(#hip-room-grid)"/>
  <g transform={`translate(${setup.x},${-setup.z}) rotate(${setup.yaw})`} data-testid="hip-trolley-plan">
   <rect x={TROLLEY_DECK.min[0]} y={-TROLLEY_DECK.max[2]} width={TROLLEY_DECK.max[0]-TROLLEY_DECK.min[0]} height={TROLLEY_DECK.max[2]-TROLLEY_DECK.min[2]} fill="#445977" stroke="#879db7" strokeWidth="10"/>
   <path d="M 0 -528 V 725" stroke="#9fb0c8" strokeWidth="8" strokeDasharray="20 18"/>
   <image href={image} x="-250" y="-610" width="500" height="1220"/>
  </g>
  <polyline points={`${point(edge(-1))} ${point(edge(1))}`} fill="none" stroke="#b9dfff" strokeWidth="26" data-testid="hip-detector-plan"/>
  <line x1={g.source[0]} y1={-g.source[2]} x2={end[0]} y2={-end[2]} stroke="#a7f5dd" strokeWidth="10" strokeDasharray="30 16" data-testid="hip-beam-plan"/>
  <circle cx={g.source[0]} cy={-g.source[2]} r="34" fill="#9ad5c4" stroke="#132232" strokeWidth="9"/>
  <circle cx={g.target[0]} cy={-g.target[2]} r="22" fill="none" stroke="#ffcaa0" strokeWidth="10" data-testid="hip-target-plan"/>
  {path?.deck&&<rect x={path.deck[0]-16} y={-path.deck[2]-16} width="32" height="32" fill="#ffd184" stroke="#132232" strokeWidth="6" data-testid="hip-deck-path-hit"/>}
  {path?.oppositeFemur&&<path d={'M '+(path.oppositeFemur[0]-19)+' '+(-path.oppositeFemur[2]-19)+' l 38 38 m 0 -38 l -38 38'} fill="none" stroke="#ff9fa3" strokeWidth="10" data-testid="hip-femur-path-hit"/>}
  {g.impact&&<circle cx={g.impact[0]} cy={-g.impact[2]} r="13" fill="#a7f5dd"/>}
 </svg>;
}

export function AdaptedHipSetup({onBack}:{onBack:()=>void}){
 const [mesh,setMesh]=useState<RegionalMesh|null>(null),[error,setError]=useState(''),[retry,setRetry]=useState(0);
 const [side,setSide]=useState<Side>('Left'),[value,setValue]=useState<HipSetup|null>(null),[group,setGroup]=useState(0),[showDeck,setShowDeck]=useState(true),[showFemur,setShowFemur]=useState(false);
 const [skinOpacity,setSkinOpacity]=useState(POSITIONING_SKIN_OPACITY);
 const canvas=useRef<HTMLCanvasElement>(null),title=useRef<HTMLHeadingElement>(null),opticalBuffers=useRef<HipOpticalBuffers|null>(null);
 useEffect(()=>{title.current?.focus();window.scrollTo(0,0);},[]);
 useEffect(()=>{
  let active=true;setError('');
  loadRegionalMesh('Hip').then(m=>{
   for(const side of ['Left','Right'] as const){referenceHipSetup(side,hipLandmarks(m,side));oppositeHipFemur(m,side);}
   if(active)setMesh(m);
  }).catch(()=>{if(active)setError('The bilateral hip model could not load.');});
  return()=>{active=false};
 },[retry]);
 const landmarks=useMemo(()=>mesh?hipLandmarks(mesh,side):null,[mesh,side]);
 const setup=value??(landmarks?initialHipSetup(side,landmarks):null);
 const g=useMemo(()=>setup&&landmarks?setupGeometry(setup,side,landmarks):null,[setup,side,landmarks]);
 const opposite=useMemo(()=>mesh?oppositeHipFemur(mesh,side):null,[mesh,side]);
 const path=useMemo(()=>g&&setup&&landmarks&&opposite?hipBeamPath(setup,g,landmarks,opposite):null,[g,setup,landmarks,opposite]);
 const deck=useMemo(()=>g&&setup?hipDeckCoverage(setup,g):null,[g,setup]);
 const femur=useMemo(()=>g&&setup&&landmarks&&opposite?hipOppositeFemurCoverage(setup,g,landmarks,opposite):null,[g,setup,landmarks,opposite]);
 const hit=g?.impact?detectorLocal(g.impact,g):null;
 const onDetector=hit&&Math.abs(hit[0])<=DETECTOR.width/2&&Math.abs(hit[1])<=DETECTOR.height/2;
 const skin=useMemo(()=>{
  if(!mesh)return null;
  const layer=mesh.registration!.materials!.indexOf('envelope'),first=mesh.layers.findIndex(l=>l===layer);
  const positions=mesh.positions.subarray(first*9),colours=new Float32Array(positions.length);
  for(let i=0;i<colours.length;i+=3){colours[i]=.88;colours[i+1]=.68;colours[i+2]=.55;}
  return {positions,colours,kind:'triangles' as const};
 },[mesh]);
 const bones=useMemo(()=>{
  if(!mesh)return null;
  const selected=mesh.layers.reduce((n,layer)=>n+Number(layer<mesh.boneCount),0);
  const positions=new Float32Array(selected*9),colours=new Float32Array(selected*9);
  let at=0;
  for(let i=0;i<mesh.layers.length;i++)if(mesh.layers[i]<mesh.boneCount){
   positions.set(mesh.positions.subarray(i*9,i*9+9),at);
   for(let j=0;j<9;j+=3)colours.set([.88,.85,.76],at+j);
   at+=9;
  }
  return {positions,colours,kind:'triangles' as const};
 },[mesh]);
 const plan=useMemo(()=>{
  if(!skin||!bones||!mesh)return '';
  const midline=mesh.registration!.hipMidlineX!;
  const image=renderRoomSurface({...bones,skin:{...skin,opacity:skinOpacity}},{...hipOpticalFrame,detectorWidthMm:500,detectorHeightMm:1220},1,0,false,p=>[p[0]-midline,p[1]]);
  const layer=document.createElement('canvas');layer.width=image.width;layer.height=image.height;
  const ctx=layer.getContext('2d');if(!ctx)return '';
  const rgba=ctx.createImageData(image.width,image.height);rgba.data.set(image.data);ctx.putImageData(rgba,0,0);
  return layer.toDataURL();
 },[skin,bones,skinOpacity,mesh]);

 useEffect(()=>{
  if(!g||!setup||!skin||!bones||!landmarks)return;
  const c=canvas.current,ctx=c?.getContext('2d');if(!c||!ctx)return;
  const job=requestAnimationFrame(()=>{
   if(!g.impact){ctx.clearRect(0,0,c.width,c.height);c.dataset.anatomyPixels='0';return;}
   if(opticalBuffers.current?.positions.length!==skin.positions.length){
    opticalBuffers.current={positions:new Float32Array(skin.positions.length),normals:new Float32Array(skin.positions.length)};
   }
   const view=renderHipDetector(skin,setup,landmarks,g,opticalBuffers.current,{bones,opacity:skinOpacity});
   c.width=view.width;c.height=view.height;
   const rgba=ctx.createImageData(c.width,c.height);rgba.data.set(view.data);ctx.putImageData(rgba,0,0);
   c.dataset.anatomyPixels=String(view.visible);
  });
  return()=>cancelAnimationFrame(job);
 },[g,setup,skin,bones,skinOpacity,landmarks]);
 function chooseSide(next:Side){if(next!==side){setSide(next);setValue(null);}}
 return <section className="sim-workspace adapted-hip" data-testid="adapted-hip-workspace">
  <button type="button" onClick={onBack}>← Change examination</button>
  <p className="eyebrow">ADAPTED VIEWS · POSITIONING EXERCISE</p>
  <h1 ref={title} tabIndex={-1}>{ADAPTED_HIP_TITLE}</h1>
  <p>Move the trolley with the patient, then align the independent tube and upright detector.</p>
  <p data-testid="adapted-hip-limit" className="adapted-hip-note"><strong>Positioning only.</strong> This partial atlas cannot yet raise the opposite leg. The detector preview shows the positioned model, not a radiograph. Exposure and image credit are unavailable.</p>
  {error?<p role="alert">{error} <button type="button" onClick={()=>setRetry(v=>v+1)}>Retry anatomy</button></p>:!setup||!g||!landmarks?<p role="status">Loading the hip anatomy…</p>:<>
   <AnatomyDisplay opacity={skinOpacity} onOpacity={setSkinOpacity} initiallyOpen={false}/>
   <div className="adapted-hip-bar"><div role="group" aria-label="Hip side">{(['Left','Right'] as const).map(v=><button key={v} type="button" aria-pressed={side===v} onClick={()=>chooseSide(v)}>{v} hip</button>)}</div>
    <button type="button" onClick={()=>setValue(referenceHipSetup(side,landmarks))}>Show centred example</button><button type="button" onClick={()=>{setValue(null);setGroup(0)}}>Reset exercise</button></div>
   <div className="adapted-hip-grid">
    <figure className="adapted-hip-plan"><figcaption>Overhead view</figcaption><Plan g={g} setup={setup} image={plan} path={path}/><small>Green: tube and horizontal central ray. Blue: upright detector. Orange ring: estimated femoral head. Amber square: deck crossing. Pink cross: opposite femur crossing.</small></figure>
    <div>
     <figure><figcaption>Detector surface preview</figcaption>
      <div className="adapted-hip-detector-frame">
       <canvas ref={canvas} aria-label="Positioned skin and bones projected onto the upright detector" data-testid="adapted-hip-detector-preview"/>
       <svg viewBox={`-${DETECTOR.width/2} -${DETECTOR.height/2} ${DETECTOR.width} ${DETECTOR.height}`} preserveAspectRatio="none" aria-hidden="true">
        {showDeck&&deck&&deck.blocked>0&&<path d={deck.path} fill="#ffb751" fillOpacity=".47" data-testid="hip-deck-overlay"/>}
        {showFemur&&femur&&femur.covered>0&&<path d={femur.path} fill="#ff849f" fillOpacity=".53" data-testid="hip-femur-overlay"/>}
        {onDetector&&<circle cx={hit[0]} cy={-hit[1]} r="6" fill="none" stroke="#a7f5dd" strokeWidth="2.5" data-testid="hip-detector-hit"/>}
       </svg>
      </div>
      {!onDetector&&<p role="status">The central ray misses the detector surface.</p>}
     </figure>
     <dl className="adapted-hip-readouts" data-testid="hip-alignment">
      <div><dt>Beam miss at hip</dt><dd data-testid="hip-target-error">{metric(g.targetError,'mm')}</dd></div>
      <div><dt>Beam miss at detector centre</dt><dd>{metric(g.detectorError,'mm')}</dd></div>
      <div><dt>Beam off perpendicular to detector</dt><dd>{metric(g.incidence,'°')}</dd></div>
      <div><dt>Neck off detector plane (estimated)</dt><dd>{metric(g.neckError,'°')}</dd></div>
     </dl>
     <div className="adapted-hip-note" data-testid="hip-central-ray-path">
      <strong>Central-ray path</strong>
      <p>A centred ray can still be obstructed.</p>
      {!path?<p>Not checked: aim the central ray onto the detector.</p>:<>
       <ul>
        <li data-testid="hip-deck-path">{path.deck?'Crosses the modelled trolley deck.':'Does not cross the modelled trolley deck.'}</li>
        <li data-testid="hip-femur-path">{path.oppositeFemur?'Crosses the opposite femur.':'Does not cross the modelled opposite femur.'}</li>
       </ul>
       <p>The readout above checks one ray. Compare it with the detector-wide view below.</p>
      </>}
     </div>
     <div className="adapted-hip-note" data-testid="hip-deck-coverage">
      <strong>Overlap on the detector</strong>
      {deck?<p data-testid="hip-deck-fraction" data-blocked={deck.blocked}>{deck.blocked?((100*deck.blocked/deck.total).toFixed(1)+'% of sampled detector sightlines cross the deck.'):'No sampled detector sightlines cross the deck.'}</p>:<p>Not checked: aim the central ray onto the detector.</p>}
      {deck&&<label className="hip-deck-toggle"><input type="checkbox" checked={showDeck} onChange={e=>setShowDeck(e.target.checked)}/> Show deck overlap in amber</label>}
      {femur&&<><p data-testid="hip-femur-fraction" data-covered={femur.covered}>{femur.covered?((100*femur.covered/femur.total).toFixed(1)+'% of sampled detector sightlines cross the modelled opposite femur.'):'No sampled detector sightlines cross the modelled opposite femur.'}</p>
       <label className="hip-deck-toggle hip-femur-toggle"><input type="checkbox" checked={showFemur} onChange={e=>setShowFemur(e.target.checked)}/> Show opposite femur in pink</label></>}
      <p>These overlays show where the tube’s sightlines meet the deck or opposite femur. They do not simulate an exposure, show overlap with the target hip specifically, or check the opposite lower leg and soft tissues.</p>
     </div>
    </div>
   </div>
   <div className="adapted-hip-controls">
    <div role="group" aria-label="Equipment to adjust">{groups.map(({name},i)=><button type="button" key={name} aria-pressed={i===group} onClick={()=>setGroup(i)}>{name}</button>)}</div>
    <fieldset><legend>{groups[group].name} adjustments</legend>{groups[group].fields.map(([key,label,unit,min,max])=>
     <label key={key}><span>{label}</span><output>{Math.round(setup[key])} {unit}</output><input aria-label={label} type="range" min={min} max={max} step="1" value={setup[key]} onChange={e=>setValue({...setup,[key]:Number(e.target.value)})}/></label>)}</fieldset>
   </div>
  </>}
  <p><small>Educational geometry, not a patient-positioning protocol. <a href="https://umsystem.pressbooks.pub/proceduresrev/chapter/hip/">Cross-table technique reference</a> · <a href="/anatomy/radregistry-source/SOURCE.txt">Atlas credits</a></small></p>
 </section>;
}
