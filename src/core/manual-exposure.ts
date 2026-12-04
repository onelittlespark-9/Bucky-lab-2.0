import type {ElbowSettings,PosedElbow} from './mesh-elbow';
import type {RadiographicPosition} from './radiographic-positions';
import {exposureReference} from './exposure-reference-library';
export type Field={x:number;y:number;width:number;height:number};
export type ExposureMode='preset'|'manual';
export const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export const closedField=(w:number,h:number):Field=>({x:w/2,y:h/2,width:0,height:0});
export const collimationOpen=(f:Pick<Field,'width'|'height'>)=>f.width>0&&f.height>0;
export function fieldCentre(f:Field){return {x:f.x+f.width/2,y:f.y+f.height/2}}
export function changeField(f:Field,w:number,h:number,key:'cx'|'cy'|'width'|'height',v:number):Field{
 const c=fieldCentre(f),width=key==='width'?clamp(v,0,w):f.width,height=key==='height'?clamp(v,0,h):f.height;
 const x=key==='cx'?clamp(v,0,w):c.x,y=key==='cy'?clamp(v,0,h):c.y;
 return {x:x-width/2,y:y-height/2,width,height};
}
export function manualStart(w:number,h:number){return {kVp:70,mAs:5,sidCm:110,grid:false,field:closedField(w,h)}}
export function intersection(a:Field,b:Field){return Math.max(0,Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y))}
export function teachingTarget(position:RadiographicPosition,pose:PosedElbow,w:number,h:number,s:ElbowSettings):{field:Field;basis:string}{
 // Chest lung surfaces are selected from the actual posed geometry. Other
 // regions lack validated anatomical landmark masks; use a nominal receptor
 // window registered to patient translation, not a claimed segmented AOI.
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
 return {field:{x:(1-fraction)*w/2+s.patientX,y:(1-fraction)*h/2+(elbow?s.patientY:-s.patientY),width:w*fraction,height:h*fraction},basis:'Approximate regional teaching window translated with the patient; not a segmented anatomical boundary or verified centring landmark.'};
}
type DetectorData={fieldMask:Uint8Array;lineIntegral:Float32Array;detectorResponse?:{primary:Float32Array;scatter:Float32Array}|null};
export function critiqueExposure(position:RadiographicPosition,s:ElbowSettings,target:Field,w:number,h:number,data:DetectorData){
 const f=s.field,receptor={x:0,y:0,width:w,height:h};
 const inside={x:Math.max(0,f.x),y:Math.max(0,f.y),width:Math.max(0,Math.min(w,f.x+f.width)-Math.max(0,f.x)),height:Math.max(0,Math.min(h,f.y+f.height)-Math.max(0,f.y))};
 const coverage=100*intersection(inside,target)/Math.max(1,target.width*target.height);
 const outside=100*(1-intersection(f,receptor)/Math.max(1,f.width*f.height));
 const c=fieldCentre(f),t=fieldCentre(target),dx=c.x-t.x,dy=c.y-t.y;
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
