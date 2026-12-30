import {lowerLegEndCoverage,type LowerLegEnds} from '../core/lower-leg-joint-coverage';
import {FOOT_OBLIQUE_CENTRING,footObliqueBeyondReceptor,footObliqueCapture} from '../core/foot-oblique-field';
import {useState} from 'react';
import type {RadiographicPosition} from '../core/radiographic-positions';
import type {ElbowSettings} from '../core/mesh-elbow';
import {changeField,fieldCentre,critiqueExposure,forearmEndCoverage,intersection,type ExposureMode,type Field,type FieldPoint,type ForearmEnds} from '../core/manual-exposure';
import {facialContactText,type FacialContact} from '../core/facial-contact';
import {exposureReference} from '../core/exposure-reference-library';
import {ABDOMEN_SOURCE_COVERAGE_LIMIT,type AbdomenFieldLandmark} from '../core/abdomen-field-guide';
import {checkPaChestField,PA_LUNG_MARGIN_MM,type PaChestField} from '../core/pa-chest-field-guide';
import {positionCorrection} from '../core/position-correction';
import './ManualExposureControls.css';
export function AcquisitionMode({mode,showAOI,onMode,onAOI,assisted,onFresh,positioningOnly=false}:{assisted:boolean;positioningOnly?:boolean;onFresh:()=>void;mode:ExposureMode;showAOI:boolean;onMode:(m:ExposureMode)=>void;onAOI:(v:boolean)=>void}){
 return <section className="manual-acquisition" aria-label="Acquisition mode"><div className="sim-console-title">ACQUISITION MODE</div><div className="acquisition-mode-buttons"><button aria-pressed={mode==='preset'} onClick={()=>onMode('preset')}>Preset exposure</button><button aria-pressed={mode==='manual'} onClick={()=>onMode('manual')}>Manual exposure</button></div><label className="aoi-switch"><input type="checkbox" role="switch" checked={showAOI} onChange={e=>onAOI(e.target.checked)}/>Show recommended area of interest</label><small>{positioningOnly?'Practise setup and collimation. This preview cannot assess the anatomy or count as image practice.':mode==='preset'?'Automatic setup: exposure factors and light field are ready. Check positioning before exposing.':'Manual setup starts with the jaws closed. Set factors, position the patient and open the field yourself. Record your judgement after exposure.'}</small>{assisted&&<p>Assistance used for this attempt. <button type="button" onClick={onFresh}>Start fresh manual attempt</button></p>}</section>
}
export function ManualFieldControls({field,w,h,onChange}:{field:Field;w:number;h:number;onChange:(f:Field)=>void}){
 const c=fieldCentre(field);
 const values=[{name:'Horizontal centring (mm)',key:'cx',value:c.x-w/2,min:-w/2,max:w/2,offset:w/2},{name:'Vertical centring (mm)',key:'cy',value:c.y-h/2,min:-h/2,max:h/2,offset:h/2},{name:'Collimation width (mm)',key:'width',value:field.width,min:0,max:w,offset:0},{name:'Collimation height (mm)',key:'height',value:field.height,min:0,max:h,offset:0}] as const;
 return <section className="manual-acquisition" aria-label="Precise centring and collimation"><div className="sim-console-title">PRECISE CENTRING &amp; COLLIMATION</div><small>Stretch or drag in the tube’s-eye view, or enter exact values here. Positive centring is right and down.</small><div className="precise-field-grid">{values.map(v=><label key={v.key}>{v.name}<input type="number" inputMode="numeric" min={v.min} max={v.max} step="1" value={Math.round(v.value)} aria-label={v.name} onChange={e=>{if(e.target.value!==''&&Number.isFinite(e.target.valueAsNumber))onChange(changeField(field,w,h,v.key,e.target.valueAsNumber+v.offset))}}/></label>)}</div></section>
}
export function RecommendedAOI({field,w,h,transform,basis,position,centering,footObliqueBones,abdomenLandmarks,paChest}:{field:Field;w:number;h:number;transform?:(f:Field)=>Field;basis:string;position:RadiographicPosition;centering?:FieldPoint;footObliqueBones?:Field;abdomenLandmarks?:readonly AbdomenFieldLandmark[];paChest?:PaChestField}){
 const x=Math.max(0,field.x),y=Math.max(0,field.y),width=Math.max(0,Math.min(w,field.x+field.width)-x),height=Math.max(0,Math.min(h,field.y+field.height)-y);
 const fit=field.x>=0&&field.y>=0&&field.x+field.width<=w&&field.y+field.height<=h;
 const project=({x,y,width,height}:Field)=>{const f={x:x/w*100,y:y/h*100,width:width/w*100,height:height/h*100};return transform?transform(f):f;};
 const d=project(centering||abdomenLandmarks||paChest?{x,y,width,height}:field);
 const shoulder=position.id==='shoulder-ap';
 const footDp=position.id==='foot-dp',footOblique=position.id==='foot-oblique',foot=footDp||footOblique;
 const footMarginOnly=!!footObliqueBones&&!fit&&!footObliqueBeyondReceptor(footObliqueBones,w,h);
 const centringLabel=shoulder?'Model shoulder joint centre':foot?'Third metatarsal base centring guide':'Approximate lower orbital rim centring guide';
 const mark=centering&&centering.x>=0&&centering.x<=w&&centering.y>=0&&centering.y<=h?project({...centering,width:0,height:0}):null;
 return <>{d.width>0&&d.height>0&&<div className="recommended-aoi" data-testid="recommended-aoi" title={basis+' '+exposureReference(position.id).areaOfInterest} style={{left:d.x+'%',top:d.y+'%',width:d.width+'%',height:d.height+'%'}}>{!abdomenLandmarks&&<span>{footMarginOnly?'GUIDE MARGIN EXTENDS OFF RECEPTOR':(centering||paChest)&&!fit?'AOI EXTENDS OFF RECEPTOR':paChest?'PA CHEST COVERAGE GUIDE':'RECOMMENDED AOI · GUIDE'}</span>}</div>}
 {abdomenLandmarks?.map(({id,name,field:f})=>{
  const left=Math.max(0,f.x),top=Math.max(0,f.y),right=Math.min(w,f.x+f.width),bottom=Math.min(h,f.y+f.height);
  if(right<=left||bottom<=top)return null;
  const b=project({x:left,y:top,width:right-left,height:bottom-top});
  return <div key={id} className="abdomen-landmark-outline" data-testid={'abdomen-outline-'+id} title={name+' source bounds'} style={{left:b.x+'%',top:b.y+'%',width:b.width+'%',height:b.height+'%'}}><span>{name}</span></div>;
 })}
 {mark&&<div className="recommended-centring" data-testid={footDp?"foot-dp-centring-guide":footOblique?"foot-oblique-centring-guide":shoulder?"shoulder-centring-guide":"facial-centring-guide"} role="img" aria-label={centringLabel} title={centringLabel+". The dashed box is the coverage guide."} style={{left:mark.x+'%',top:mark.y+'%'}}/>}
 {centering&&(!fit||!mark)&&<p className="aoi-position-warning" role="status">{footMarginOnly&&mark?'Only the guide’s teaching margin extends beyond the receptor. The projected foot bones fit on the receptor.':foot?'Part of the foot guide is outside the receptor. Reposition the foot; opening the field cannot bring it back onto the receptor.':shoulder?'Part of the shoulder guide is outside the receptor. Reposition the patient to bring it into view.':'Part of the facial guide is outside the receptor. Reposition the head to bring it into view.'}</p>}</>;
}
export function AbdomenLandmarkCoverage({landmarks,field,w,h}:{landmarks:readonly AbdomenFieldLandmark[];field:Field;w:number;h:number}){
 const panel={x:0,y:0,width:w,height:h};
 const x=Math.max(0,field.x),y=Math.max(0,field.y),right=Math.min(w,field.x+field.width),bottom=Math.min(h,field.y+field.height);
 const captured={x,y,width:Math.max(0,right-x),height:Math.max(0,bottom-y)};
 const open=field.width>0&&field.height>0;
 return <div className="abdomen-landmark-coverage" data-testid="abdomen-landmark-coverage">
  <strong>Abdominal landmark coverage</strong>
  <ul>{landmarks.map(({id,name,field:f})=>{
   const area=f.width*f.height,inside=intersection(panel,f)/area,hit=intersection(captured,f)/area;
   const state=inside<.999?'extends off the receptor':!open?'collimators closed':hit<.001?'outside the field':hit<.999?'partly outside the field':'within the field';
   return <li key={id} data-testid={'abdomen-coverage-'+id}>{name}: {state}{open&&inside<.999&&hit<.999?' ('+(hit*100).toFixed(0)+'% of bounds in the field)':''}.</li>;
  })}</ul>
  <small>These are projected source bounds, not a check of organ visibility or complete abdominal coverage. {ABDOMEN_SOURCE_COVERAGE_LIMIT}</small>
 </div>;
}

export function PaChestFieldReview({target,field,w,h}:{target:PaChestField;field:Field;w:number;h:number}){
 const q=checkPaChestField(target,field,w,h);
 return <div className="pa-chest-field-review" data-testid="pa-chest-field-review">
  <strong>PA chest field check</strong>
  {q.lungs.some(l=>l.offReceptor)&&<p>Part of a projected lung lies outside the receptor. Reposition the patient; opening the jaws cannot capture it.</p>}
  {!q.open?<p>No field on the receptor yet. Open both pairs of jaws over the lungs.</p>:<ul>{q.lungs.map(l=>{
   const cut=[l.apexCut?'apex':null,l.baseCut?'base (check the costophrenic angle)':null,l.sideCut?'side':null].filter(Boolean);
   return <li key={l.side}>{l.side} lung: {cut.length?'potential cut-off: projected '+cut.join(', ')+' outside the captured field':'projected bounds within the field'}.</li>;
  })}</ul>}
  {q.lateralRibCut&&<p>A lateral chest boundary lies outside the captured field. Check the side edges and patient centring.</p>}
  {q.belowLungsMm!==null&&<p>Lower field edge: {(q.belowLungsMm/10).toFixed(1)} cm below the lowest projected lung point. {q.belowLungsMm>PA_LUNG_MARGIN_MM+1?'There is room to bring up the lower edge; keep both lung bases in the field.':!q.marginFits?'Both lungs fit, but the complete chest guide is not covered.':'The lungs, lateral chest boundaries and simulator margin fit.'}</p>}
  <small>Checks projected source bounds only, not visible anatomy or diagnostic quality. The diaphragm does not move with inspiration in this model.</small>
 </div>;
}

function LowerLegCoverage({ends,field,w,h,previous=false}:{ends:LowerLegEnds;field:Field;w:number;h:number;previous?:boolean}){
 const prefix=previous?'previous-':'';
 return <div data-testid={`${prefix}lower-leg-joint-coverage`}>
  <h4>Check the knee and ankle separately</h4>
  <ul>{(['knee','ankle'] as const).map(end=>{
   const status=lowerLegEndCoverage(ends[end],field,w,h);
   const name=end==='knee'?'Knee':'Ankle';
   return <li key={end} data-testid={`${prefix}lower-leg-${end}-coverage`} data-coverage={status}>{name}: {status==='fits'?'projected joint-end bounds fit.':status==='off-receptor'?'part of the joint-end bounds lies beyond the receptor. Widening the field cannot recover it; review patient and detector alignment.':status==='outside-field'?'the joint-end bounds are outside the captured field. Re-centre or extend the field towards them.':'the field clips the projected joint-end bounds. Check the field edge and centring.'}</li>;
  })}</ul>
  <p>These are model coverage checks, not an assessment of joint alignment or diagnostic adequacy. If both ends cannot fit together, consider how to demonstrate them separately under the relevant protocol.</p>
 </div>;
}

// Keep guidance behind the submitted independent review. The offsets are
// projected detector distances; do not imply an equal physical patient move.
export type CorrectionSnapshot={target:Field;field:Field;footObliqueBones?:Field;lowerLegEnds?:LowerLegEnds};
export function DirectionalCorrection({target,field,w,h,footObliqueBones,lowerLegEnds,previous=false}:CorrectionSnapshot&{w:number;h:number;previous?:boolean}){
 // The nominal long-leg rectangle is not a joint coverage measurement.
 // Reuse the registered independent end verdict for the captured frame;
 // never imply that moving one end guarantees the other will fit.
 if(lowerLegEnds)return <section className="directional-correction" data-testid="directional-correction">
  <h3>{previous?'Previous exposure correction':'Correct the positioning'}</h3>{previous&&<p>From the last reviewed exposure; this is not live positioning guidance.</p>}
  <LowerLegCoverage ends={lowerLegEnds} field={field} w={w} h={h} previous={previous}/>
 </section>;
 const c=positionCorrection(target,field,w,h,footObliqueBones);
 const footCapture=footObliqueBones&&footObliqueCapture(footObliqueBones,target,field,w,h);
 if(!c.valid)return null;
 const direction={left:'Towards the left',right:'Towards the right',up:'Towards the top',down:'Towards the bottom'};
 const arrow={left:'←',right:'→',up:'↑',down:'↓'};
 return <section className="directional-correction" data-testid="directional-correction">
  <h3>{previous?'Previous exposure correction':'Correct the positioning'}</h3>{previous&&<p>From the last reviewed exposure; this is not live positioning guidance.</p>}
  <p>Directions refer to the tube’s-eye view, not the displayed radiograph.</p>
  {c.oversize?<p>The teaching target is larger than the receptor. Check detector size or the need for separate views; translation alone cannot fit it.</p>:c.corrections.length?<ul>{c.corrections.map(item=><li key={item.kind+item.direction} data-direction={item.direction} data-kind={item.kind} data-offset-mm={item.mm.toFixed(3)}>
   <span aria-hidden="true">{arrow[item.direction]} </span><strong>{item.kind==='patient'?'Move anatomy':'Extend light field'} · {direction[item.direction]}</strong> <span data-no-translate>{Math.ceil(item.mm)} mm</span>
  </li>)}</ul>:footCapture==='margin-only'?<p>The projected foot bone bounds fit the capture. Only the extra teaching margin is cut off. Check the image for soft-tissue coverage.</p>:<p>The teaching target fits within the captured field. Check alignment and image quality before accepting.</p>}
  <small>Distances are projected teaching-guide offsets, not measured clinical landmarks or exact patient travel. Use the blue anatomy control or the light-field edges, then check the next simulated image. Rotation, flexion and clinical adequacy still require image review.</small>
 </section>;
}
export function ExposureCritique({position,settings,target,centering,footObliqueBones,faceContact,w,h,result,basis,abdomenLandmarks,paChest,forearmEnds,lowerLegEnds,reviewed,onReview}:{position:RadiographicPosition;settings:ElbowSettings;target:Field;centering?:FieldPoint;footObliqueBones?:Field;faceContact?:FacialContact;w:number;h:number;result:Parameters<typeof critiqueExposure>[5];basis:string;abdomenLandmarks?:readonly AbdomenFieldLandmark[];paChest?:PaChestField;forearmEnds?:ForearmEnds;lowerLegEnds?:LowerLegEnds;reviewed:boolean;onReview:()=>void}){
 const [observation,setObservation]=useState('');
 const [decision,setDecision]=useState('');
 if(!reviewed)return <section className="manual-acquisition" aria-label="Independent PLATECAANN review">
   <h2>Review your radiograph</h2>
   <p>Check patient identification, labels, area of interest, technique, exposure, collimation, artefacts and abnormalities. Consider the need for a repeat or further projections.</p>
   <label>Image evidence and rationale<textarea value={observation} onChange={e=>setObservation(e.target.value)}/></label>
   <label>Acquisition decision<select value={decision} onChange={e=>setDecision(e.target.value)}>
     <option value="">Choose a decision</option><option>Accept</option><option>Repeat with correction</option><option>Seek advice or further projections</option>
   </select></label>
   <button disabled={!observation.trim()||!decision} onClick={onReview}>Submit independent review</button>
 </section>;
 const q=critiqueExposure(position,settings,target,w,h,result,centering),ref=position.exposure,fmt=(n:number)=>(Math.abs(n)<.05?0:n).toFixed(1);
 const shoulderAP=position.id==='shoulder-ap';
 const footCapture=footObliqueBones&&footObliqueCapture(footObliqueBones,target,settings.field,w,h);
 return <section className="manual-acquisition exposure-critique" data-testid="manual-exposure-critique" aria-label="Manual radiograph critical analysis">
 <div className="sim-console-title">CRITICAL IMAGE ANALYSIS</div><p>Manual exposure · independent practice. Educational technical assessment, not a clinical report or automated pass.</p>
 <p><strong>Your decision:</strong> {decision}. <span data-no-translate>{observation}</span></p>
 <h3>Area of interest &amp; collimation</h3>{paChest&&<PaChestFieldReview target={paChest} field={settings.field} w={w} h={h}/>} {abdomenLandmarks&&<AbdomenLandmarkCoverage landmarks={abdomenLandmarks} field={settings.field} w={w} h={h}/>}{forearmEnds&&<div data-testid="forearm-end-coverage">
  <h4>Check both joint ends</h4>
  <ul>{(['elbow','wrist'] as const).map(end=>{
   const status=forearmEndCoverage(forearmEnds[end],settings.field,w,h);
   const label=end==='elbow'?'Elbow':'Wrist';
   return <li key={end} data-testid={`forearm-${end}-coverage`} data-coverage={status}>{label}: {status==='fits'?'projected joint-end bounds fit.':status==='off-receptor'?'joint end runs off the receptor. Reposition the forearm or check receptor alignment; opening the light field alone cannot recover it.':status==='outside-field'?'joint end is outside the light field. Re-centre or extend the field towards it.':'light field clips the joint end. Adjust that field edge or re-centre.'}</li>;
  })}</ul><p>These checks use projected bone bounds, not joint alignment or a clinical pass.</p>
 </div>}<p>Required anatomy: {q.guide.areaOfInterest}</p><p>Field {fmt(q.fieldWidth/10)} × {fmt(q.fieldHeight/10)} cm; {!lowerLegEnds&&`${fmt(q.coverage)}% of the teaching target rectangle captured; `} {fmt(q.outside)}% of field outside receptor; {fmt(q.excess)}% of the captured field outside the target rectangle.</p><p>{paChest||footCapture||lowerLegEnds?'':q.coverage<100?'Potential cut-off: check the missing anatomy; adjust centring and field before considering a justified repeat.':abdomenLandmarks?'The landmark bounds fit; this does not establish complete abdomen coverage.':'Teaching target is largely covered. Confirm all required anatomy is demonstrated before acceptance.'} {!footCapture&&!lowerLegEnds&&q.excess>0?'Field extends beyond the teaching target; consider tighter restriction without excluding required anatomy.':''} {q.outside>0?'Part of the irradiated field misses the receptor. Review beam alignment and field size.':''}</p>{footCapture&&<p data-testid={footCapture==='off-receptor'?'foot-oblique-off-receptor':'foot-oblique-capture'} data-coverage={footCapture}>{footCapture==='off-receptor'?'Part of the projected foot bone bounds lies outside the detector. Check the foot and detector position; widening the field cannot recover it.':footCapture==='bone-clipped'?'The captured field does not cover all projected foot bone bounds. Check the collimation and centring.':footCapture==='margin-only'?'The projected foot bone bounds fit the capture. Only the extra teaching margin is cut off. Check the image for soft-tissue coverage.':'The projected foot bone bounds and teaching margin fit. Check the image itself before judging adequacy.'}</p>}<small>{basis} Rectangular overlap is a geometry proxy, not the percentage of diagnostic anatomy visible.</small>
 <h3>Centring &amp; positioning</h3><p data-testid={shoulderAP?'shoulder-centring-review':undefined}>Field centre relative to {centering?(shoulderAP?'the model’s projected shoulder joint centre':position.id==='foot-oblique'?FOOT_OBLIQUE_CENTRING:'the model’s lower orbital rim midpoint'):'the target centre'}: {fmt(q.dx)} mm horizontal, {fmt(q.dy)} mm vertical. {Math.round(q.dx)!==0||Math.round(q.dy)!==0?(shoulderAP?'Centre is displaced from the model joint; check the clinical landmark and patient alignment.':'Centre is displaced from the teaching target; check the palpable landmark and anatomy-to-receptor alignment.'):'Centre is near the teaching target; verify the anatomical landmark.'}</p><p>Expected centring: {q.guide.centringPoint} {shoulderAP||position.id==='hip-ap'?'Whole-patient rotation':'Axial rotation adjustment'} {q.rotation}°; tube angle differs from the preset by {fmt(q.angleDifference)}°.</p>{shoulderAP?<p data-testid="shoulder-arm-rotation-review">Arm rotation was not assessed. The upper arm and shoulder girdle turn together in this model; the image cannot confirm an internal or external arm position.</p>:<ul>{q.guide.rotationChecks.map(v=><li key={v}>{v}</li>)}</ul>}{position.id==='hip-ap'&&<p>Turning this model changes the whole pelvis and both legs together. The simulator does not assess independent femoral rotation.</p>}{faceContact&&<p data-testid="facial-contact-review">{facialContactText(faceContact)} A close chin alone does not show that the nose and chin both touch.</p>}
 <DirectionalCorrection target={target} footObliqueBones={footObliqueBones} lowerLegEnds={lowerLegEnds} field={settings.field} w={w} h={h}/>
 <h3>Exposure factors &amp; image formation</h3><p>Acquired: {q.kVp} kVp · {q.mAs} mAs · {q.sid} cm SID · {q.grid?'grid in':'no grid'}. Teaching reference: {ref.kVp} kVp · {ref.mAs} mAs · {ref.sidCm} cm.</p><p>Approximate incident fluence relative to reference: {q.fluenceRatio.toFixed(2)}×. {q.fluenceRatio<1?'Lower modelled output may increase quantum noise, particularly through thick anatomy.':q.fluenceRatio>1?'Higher modelled output warrants scrutiny for unnecessary exposure; do not judge dose from digital brightness.':'Output is broadly comparable to the simulator reference, but adequacy depends on attenuation and the clinical question.'} {q.kVp<ref.kVp?'Lower kVp changes penetration and subject contrast.':q.kVp>ref.kVp?'Higher kVp changes penetration, scatter and subject contrast.':''} {q.sid!==ref.sidCm?'SID changes fluence and magnification; consider inverse-square compensation and geometry.':''}</p>
 <p>Grid {q.grid?'reduces modelled scatter and primary transmission':'is absent; scatter may reduce contrast in thicker anatomy'}. {q.meanPrimary!==null&&<>Mean primary signal within attenuating pixels: {q.meanPrimary.toFixed(1)} arbitrary counts. </>}{q.scatterFraction!==null&&<>Modelled scatter fraction: {fmt(q.scatterFraction)}%.</>}</p><small>These are uncalibrated model quantities, not EI, KAP or patient dose. Relative fluence ignores patient thickness and AEC; no clinical exposure limits are inferred.</small>
 {q.lowSignalFraction!==null&&<p>Low primary signal (under 25 simulated counts): {fmt(q.lowSignalFraction)}% of attenuating pixels. This is an educational photon-starvation indicator, not a clinical exposure index.</p>}
 <h3>Diagnostic adequacy and repeat decision</h3><p>{q.tissuePixels===0?'No measurable attenuating anatomy in the field; check centring and coverage.':'Inspect the image for cortical/soft-tissue detail, superimposition, motion and artefacts. Automated pathology, marker and clinical sharpness assessment is not available.'}</p><ul>{q.guide.qualityChecks.map(v=><li key={v}>{v}</li>)}</ul>{q.guide.clinicalOnlyQualityChecks&&<div data-testid="pa-inspiration-limit">
  <h4>Inspiration: not assessed</h4>
  <p>This simulated PA chest uses a fixed breathing state. Even if both projected lungs fit, that does not establish adequate inspiration. A high-looking diaphragm on its own does not tell you whether the field was too wide.</p>
  <p><strong>On a clinical image:</strong> {q.guide.clinicalOnlyQualityChecks.join(' ')}</p>
 </div>}<p>Repeat only if the diagnostic question cannot be answered and the additional exposure is justified; identify the specific correction first. Consider further projections under local protocols.</p></section>
}
