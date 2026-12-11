// A sagittal geometry exercise, not a clinical projection or acquisition.
export const SEATED_TILTED_SHOULDER_ID='shoulder-seated-tilted-receptor-setup';
export const SEATED_TILTED_SHOULDER_TITLE='Seated shoulder · Tilted receptor';
export const TILTED_PANEL={width:240,height:300};
const DEG=Math.PI/180,SOURCE_DEPTH=720,SHOULDER_ABOVE_SEAT=625,TORSO_DEPTH=50;
export type SidePoint={z:number;y:number};
export type TiltedShoulderSetup={seat:number;depth:number;tubeY:number;caudal:number;receptorY:number;pitch:number};
const dot=(a:SidePoint,b:SidePoint)=>a.z*b.z+a.y*b.y;
const relative=(a:SidePoint,b:SidePoint):SidePoint=>({z:a.z-b.z,y:a.y-b.y});
const at=(p:SidePoint,v:SidePoint,d:number):SidePoint=>({z:p.z+v.z*d,y:p.y+v.y*d});
export function tiltedShoulderGeometry(s:TiltedShoulderSetup){
 const target={z:s.depth,y:s.seat+SHOULDER_ABOVE_SEAT},tube={z:SOURCE_DEPTH,y:s.tubeY},receptor={z:0,y:s.receptorY};
 const tubeAngle=s.caudal*DEG,tilt=s.pitch*DEG;
 // A positive detector pitch leans its normal toward the higher focal spot.
 const ray={z:-Math.cos(tubeAngle),y:-Math.sin(tubeAngle)},normal={z:Math.cos(tilt),y:Math.sin(tilt)},vertical={z:-Math.sin(tilt),y:Math.cos(tilt)};
 const directionToPlane=dot(ray,normal),d=dot(relative(receptor,tube),normal)/directionToPlane;
 const impact=d>0&&Number.isFinite(d)&&directionToPlane<-1e-6?at(tube,ray,d):null;
 const landing=impact?dot(relative(impact,receptor),vertical):null;
 const throughPanel=landing!==null&&Math.abs(landing)<=TILTED_PANEL.height/2+1e-8;
 const targetAlong=dot(relative(target,tube),ray);
 const jointClosest=at(tube,ray,Math.max(0,Math.min(impact?d:0,targetAlong)));
 const jointMiss=impact?Math.hypot(target.z-jointClosest.z,target.y-jointClosest.y):null;
 const half=TILTED_PANEL.height/2,top=at(receptor,vertical,half),bottom=at(receptor,vertical,-half);
 const torso={near:s.depth-TORSO_DEPTH,far:s.depth+TORSO_DEPTH,low:s.seat,high:target.y+TORSO_DEPTH};
 // Reject overlap with the drawn rectangular torso cross-section. No
 // mechanical travel limit, chair collision or full-patient claim is made.
 let lo=-half,hi=half;
 for(const [k,min,max] of [['z',torso.near,torso.far],['y',torso.low,torso.high]] as const){
  const v=vertical[k],o=receptor[k];
  if(Math.abs(v)<1e-9){if(o<min||o>max){lo=Infinity;break;}}
  else{const a=(min-o)/v,b=(max-o)/v;lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));}
 }
 const crossesTorso=lo<=hi;
 const incidence=Math.acos(Math.min(1,Math.max(-1,-directionToPlane)))/DEG;
 return {target,tube,receptor,top,bottom,impact,landing,throughPanel,jointMiss,crossesTorso,incidence,torso};
}
export function workedTiltedShoulder(seat=455,depth=205):TiltedShoulderSetup{
 const targetY=seat+SHOULDER_ABOVE_SEAT;
 return {seat,depth,tubeY:targetY+SOURCE_DEPTH-depth,caudal:45,receptorY:targetY-depth,pitch:45};
}
export function initialTiltedShoulder():TiltedShoulderSetup{
 const s=workedTiltedShoulder();
 return {...s,caudal:31,pitch:0,receptorY:s.receptorY+105};
}
