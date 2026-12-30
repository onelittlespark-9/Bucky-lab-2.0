import {lowerLegJointBounds,type LowerLegEnds} from './lower-leg-joint-coverage';
import {footObliqueTarget} from './foot-oblique-field';
import type {ElbowSettings,PosedElbow} from './mesh-elbow';
import type {RadiographicPosition} from './radiographic-positions';
import {receptorPoint} from './room-surface-projection';
import {footDpTarget} from './foot-dp-field';
import {facialTeachingTarget} from './facial-guidance';
import {abdomenLandmarkField,projectAbdomenLandmarks,type AbdomenFieldLandmark} from './abdomen-field-guide';
import {paChestField,PA_FIELD_BASIS,type PaChestField} from './pa-chest-field-guide';
import {exposureReference} from './exposure-reference-library';
export type FieldPoint={x:number;y:number};
export type Field=FieldPoint&{width:number;height:number};
export type ForearmEnds=Record<'elbow'|'wrist',Field>;
export type TeachingTarget={field:Field;forearmEnds?:ForearmEnds;lowerLegEnds?:LowerLegEnds;footObliqueBones?:Field;centering?:FieldPoint;abdomenLandmarks?:readonly AbdomenFieldLandmark[];paChest?:PaChestField;basis:string};
export type ExposureMode='preset'|'manual';
export const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export const closedField=(w:number,h:number):Field=>({x:w/2,y:h/2,width:0,height:0});
// A small square in detector millimetres, not a region-specific suggested field.
export const STARTER_COLLIMATION_MM=64;
export function starterField(w:number,h:number):Field{
 const side=Math.min(w,h,STARTER_COLLIMATION_MM);
 return {x:(w-side)/2,y:(h-side)/2,width:side,height:side};
}
export const collimationOpen=(f:Pick<Field,'width'|'height'>)=>f.width>0&&f.height>0;
export function fieldCentre(f:Field){return {x:f.x+f.width/2,y:f.y+f.height/2}}
export function changeField(f:Field,w:number,h:number,key:'cx'|'cy'|'width'|'height',v:number):Field{
 const c=fieldCentre(f),width=key==='width'?clamp(v,0,w):f.width,height=key==='height'?clamp(v,0,h):f.height;
 const x=key==='cx'?clamp(v,0,w):c.x,y=key==='cy'?clamp(v,0,h):c.y;
 return {x:x-width/2,y:y-height/2,width,height};
}
export function manualStart(w:number,h:number){return {kVp:70,mAs:5,sidCm:110,grid:false,field:closedField(w,h)}}
// Automatic setup is exposure-ready, without claiming that every atlas
// has a clinically validated anatomical coverage boundary. PA chest has
// a qualified fitted source field; all other views retain the full receptor.
export function automaticField(w:number,h:number,target?:TeachingTarget|null):Field{
 const f=target?.paChest?.field;
 if(f&&f.width>0&&f.height>0&&f.x>=0&&f.y>=0&&f.x+f.width<=w&&f.y+f.height<=h)return {...f};
 return {x:0,y:0,width:w,height:h};
}
export function intersection(a:Field,b:Field){return Math.max(0,Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y))}
// The forearm range is based on both shafts, the proximal carpal row
// and the actual distal humerus, not a rectangle floating over the limb.
export function forearmTarget(position:RadiographicPosition,pose:PosedElbow,w:number,h:number,s:ElbowSettings):Field|null {
 return forearmGeometry(position,pose,w,h,s)?.field??null;
}
function forearmGeometry(position:RadiographicPosition,pose:PosedElbow,w:number,h:number,s:ElbowSettings):{field:Field;forearmEnds:ForearmEnds}|null {
 const names=pose.forearmBoneNames;
 if(!names)return null;
 const layers=['ta2-1210.l','ta2-1230.l','ta2-1250.l','ta2-1252.l','ta2-1254.l','ta2-1255.l'].map(n=>names.indexOf(n));
 const humerus=names.indexOf('ta2-1180.l'),include=new Set(layers);
 if(humerus<0||layers.some(l=>l<0))return null;
 const p=pose.positions;
 // The current AP and lateral sources are rigid about the longitudinal axis.
 // Use each shaft's native longitudinal end bands; do not reuse this
 // longitudinal split if/when the forearm source supports elbow flexion.
 const range=new Map([humerus,...layers.slice(0,2)].map(l=>[l,{min:Infinity,max:-Infinity}]));
 for(let i=0;i<pose.layers.length;i++){
  const r=range.get(pose.layers[i]);if(!r)continue;
  for(let j=i*9+1;j<i*9+9;j+=3){r.min=Math.min(r.min,p[j]);r.max=Math.max(r.max,p[j]);}
 }
 if([...range.values()].some(r=>!Number.isFinite(r.min)))return null;
 const distalHumerus=range.get(humerus)!.min;
 const sid=(s.sidCm??position.exposure.sidCm)*10;
 const g={sidMm:sid,sourceDistanceMm:sid,tubeAngleDeg:s.tubeAngleDeg??position.tubeAngleDeg,
  detectorWidthMm:w,detectorHeightMm:h,beam:position.beam,field:s.field};
 const bounds=()=>({x0:Infinity,y0:Infinity,x1:-Infinity,y1:-Infinity});
 const all=bounds(),elbow=bounds(),wrist=bounds();
 const add=(b:ReturnType<typeof bounds>,x:number,y:number)=>{
  b.x0=Math.min(b.x0,x);b.x1=Math.max(b.x1,x);b.y0=Math.min(b.y0,y);b.y1=Math.max(b.y1,y);
 };
 const rect=(b:ReturnType<typeof bounds>,margin=0):Field=>({x:b.x0-margin,y:b.y0-margin,width:b.x1-b.x0+2*margin,height:b.y1-b.y0+2*margin});
 for(let i=0;i<pose.layers.length;i++){
  const l=pose.layers[i];
  if(!include.has(l)&&l!==humerus)continue;
  for(let j=i*9;j<i*9+9;j+=3){
   if(l===humerus&&p[j+1]>distalHumerus+32)continue;
   const [rx,ry]=receptorPoint([p[j],p[j+1],p[j+2]],g),x=w/2+rx,y=h/2-ry;
   add(all,x,y);
   const r=range.get(l);
   if(l===humerus||(r&&p[j+1]>=r.max-25))add(elbow,x,y);
   if(l!==humerus&&(!r||p[j+1]<=r.min+25))add(wrist,x,y);
  }
 }
 if([all,elbow,wrist].some(b=>!(b.x1>b.x0&&b.y1>b.y0)))return null;
 return {field:rect(all,8),forearmEnds:{elbow:rect(elbow),wrist:rect(wrist)}};
}
export function forearmEndCoverage(end:Field,field:Field,w:number,h:number){
 const left=Math.max(0,field.x),top=Math.max(0,field.y);
 const captured={x:left,y:top,width:Math.max(0,Math.min(w,field.x+field.width)-left),height:Math.max(0,Math.min(h,field.y+field.height)-top)};
 const area=end.width*end.height;
 if(intersection({x:0,y:0,width:w,height:h},end)<area-1e-6)return 'off-receptor';
 return intersection(captured,end)>=area-1e-6?'fits':intersection(captured,end)>1e-6?'clipped':'outside-field';
}
export function teachingTarget(position:RadiographicPosition,pose:PosedElbow,w:number,h:number,s:ElbowSettings,sourceKind?:string,boneNames?:readonly string[]):TeachingTarget{
 if(position.id==='chest-pa-erect'&&sourceKind==='radregistry-credited-candidate'){
  const paChest=paChestField(pose,w,h,s);
  if(paChest)return {field:paChest.field,paChest,basis:PA_FIELD_BASIS};
 }
 if(position.id==='abdomen-ap-supine'&&pose.abdomenPose){
  const abdomenLandmarks=projectAbdomenLandmarks(pose.abdomenPose,w,h,Math.max(700,(s.sidCm??position.exposure.sidCm)*10),s.tubeAngleDeg??position.tubeAngleDeg);
  if(abdomenLandmarks?.length)return {field:abdomenLandmarkField(abdomenLandmarks),abdomenLandmarks,basis:'Projected source bounds of both kidneys and the bladder, not a complete abdominal area of interest.'};
 }
 if(position.region==='Facial bones'&&pose.facialGuide){
  const target=facialTeachingTarget(pose.facialGuide,w,h,s);if(target)return target;
 }
 if(position.id==='foot-dp'){
  const target=footDpTarget(pose,w,h,s.sidCm??position.exposure.sidCm,s.tubeAngleDeg??position.tubeAngleDeg);
  if(target)return target;
 }
 if(position.id==='foot-oblique'){
  const target=footObliqueTarget(pose,w,h,s.sidCm??position.exposure.sidCm,s.tubeAngleDeg??position.tubeAngleDeg);if(target)return target;
 }
 if(position.region==='Forearm'){
  const coverage=forearmGeometry(position,pose,w,h,s);
  if(coverage)return {...coverage,basis:'Projected radius, ulna, proximal carpals and distal humerus plus an 8 mm teaching margin. This measures coverage, not elbow flexion or joint alignment.'};
 }
 // Use registered lung surfaces when available; otherwise use a nominal
 // receptor window rather than claiming segmented anatomy.
 if(position.region==='Chest'&&pose.chestLayerNames){
  const ids=new Set(pose.chestLayerNames.flatMap((n,i)=>n==='lung_l'||n==='lung_r'?[i]:[]));
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  const sid=(s.sidCm??180)*10,tan=Math.tan((s.tubeAngleDeg??0)*Math.PI/180);
  for(let i=0;i<pose.layers.length;i++)if(ids.has(pose.layers[i]))for(let j=i*9;j<i*9+9;j+=3){
   const z=pose.positions[j+2],m=sid/Math.max(1,sid-z),x=w/2+pose.positions[j]*m,y=h/2-(pose.positions[j+1]+z*tan)*m;
   x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
  }
  if(x1>x0&&y1>y0)return {field:{x:x0-8,y:y0-8,width:x1-x0+16,height:y1-y0+16},basis:'Projected lung-surface bounds plus an 8 mm teaching margin; not a complete thoracic anatomical validation.'};
 }
 const elbow=position.region==='Elbow',fraction=elbow?.72:.8;
 const field={x:(1-fraction)*w/2+s.patientX,y:(1-fraction)*h/2+(elbow?s.patientY:-s.patientY),width:w*fraction,height:h*fraction};
 if((position.id==='tibfib-ap'||position.id==='tibfib-lateral')&&boneNames){
  const lowerLegEnds=lowerLegJointBounds(pose,boneNames,w,h,(s.sidCm??position.exposure.sidCm)*10,s.tubeAngleDeg??position.tubeAngleDeg);
  if(lowerLegEnds)return {field,lowerLegEnds,basis:'Knee and ankle feedback uses the projected model bones and sampled detector field. The centring target is still approximate.'};
 }
 if(position.id==='shoulder-ap'&&pose.shoulderJoint){
  const sid=(s.sidCm??position.exposure.sidCm)*10;
  const [rx,ry]=receptorPoint(pose.shoulderJoint,{sidMm:sid,sourceDistanceMm:sid,tubeAngleDeg:s.tubeAngleDeg??position.tubeAngleDeg,
    detectorWidthMm:w,detectorHeightMm:h,beam:position.beam,field:s.field});
  return {field,centering:{x:w/2+rx,y:h/2-ry},basis:'The centre mark follows the projected source joint capsule. The rectangle remains an approximate coverage guide; the mark is not a palpated coracoid.'};
 }
 return {field,basis:'Approximate regional teaching window translated with the patient; not a segmented anatomical boundary or verified centring landmark.'};
}
type DetectorData={fieldMask:Uint8Array;lineIntegral:Float32Array;detectorResponse?:{primary:Float32Array;scatter:Float32Array}|null};
export function critiqueExposure(position:RadiographicPosition,s:ElbowSettings,target:Field,w:number,h:number,data:DetectorData,centering?:FieldPoint){
 const f=s.field,receptor={x:0,y:0,width:w,height:h};
 const inside={x:Math.max(0,f.x),y:Math.max(0,f.y),width:Math.max(0,Math.min(w,f.x+f.width)-Math.max(0,f.x)),height:Math.max(0,Math.min(h,f.y+f.height)-Math.max(0,f.y))};
 const coverage=100*intersection(inside,target)/Math.max(1,target.width*target.height);
 const outside=100*(1-intersection(f,receptor)/Math.max(1,f.width*f.height));
 const c=fieldCentre(f),t=centering??fieldCentre(target),dx=c.x-t.x,dy=c.y-t.y;
 const excess=100*(1-intersection(inside,target)/Math.max(1,inside.width*inside.height));
 const ref=position.exposure,dist=s.sidCm??ref.sidCm;
 const fluenceRatio=s.mAs/ref.mAs*(ref.sidCm/dist)**2*(s.kVp/ref.kVp)**1.5;
 let count=0,tissue=0,primary=0,scatter=0,lowSignal=0;
 for(let i=0;i<data.fieldMask.length;i++)if(data.fieldMask[i]){
  count++;if(data.lineIntegral[i]>.05){tissue++;if(data.detectorResponse&&data.detectorResponse.primary[i]<25)lowSignal++;primary+=data.detectorResponse?.primary[i]??0;scatter+=data.detectorResponse?.scatter[i]??0;}
 }
 const guide=exposureReference(position.id);
 return {coverage,outside,excess,dx,dy,fluenceRatio,fieldPixels:count,tissuePixels:tissue,lowSignalFraction:tissue&&data.detectorResponse?100*lowSignal/tissue:null,meanPrimary:tissue&&data.detectorResponse?primary/tissue:null,scatterFraction:primary+scatter>0?100*scatter/(primary+scatter):null,guide,angleDifference:(s.tubeAngleDeg??0)-position.tubeAngleDeg,rotation:s.rotation,fieldWidth:f.width,fieldHeight:f.height,grid:!!s.detector?.grid,kVp:s.kVp,mAs:s.mAs,sid:dist};
}
