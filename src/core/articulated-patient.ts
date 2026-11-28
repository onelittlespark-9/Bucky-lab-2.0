import type{FullBodyPose,JointPose,PatientStance}from'./radiographic-positions';
export type PatientJoint='root'|'head'|'leftShoulder'|'rightShoulder'|'leftElbow'|'rightElbow'|'leftHip'|'rightHip'|'leftKnee'|'rightKnee';
export interface JointTransform{joint:PatientJoint;parent:PatientJoint|null;rotation:[number,number,number]}
const r=(p:JointPose={}):[number,number,number]=>[p.flexion??0,p.rotation??0,p.abduction??0];
export function poseToJointTransforms(p:FullBodyPose):JointTransform[]{return[
 {joint:'root',parent:null,rotation:[p.bodyPitch,p.bodyYaw,p.bodyRoll]},
 {joint:'head',parent:'root',rotation:[p.headExtension,p.headRotation,0]},
 {joint:'leftShoulder',parent:'root',rotation:r(p.leftShoulder)},{joint:'rightShoulder',parent:'root',rotation:r(p.rightShoulder)},
 {joint:'leftElbow',parent:'leftShoulder',rotation:r(p.leftElbow)},{joint:'rightElbow',parent:'rightShoulder',rotation:r(p.rightElbow)},
 {joint:'leftHip',parent:'root',rotation:r(p.leftHip)},{joint:'rightHip',parent:'root',rotation:r(p.rightHip)},
 {joint:'leftKnee',parent:'leftHip',rotation:r(p.leftKnee)},{joint:'rightKnee',parent:'rightHip',rotation:r(p.rightKnee)}]}
export function stanceTransform(s:PatientStance){switch(s){case'supine':return{pitch:90,roll:0};case'prone':return{pitch:-90,roll:0};case'decubitus':return{pitch:0,roll:90};default:return{pitch:0,roll:0}}}
export function poseSummary(p:FullBodyPose){const moving=poseToJointTransforms(p).filter(j=>j.rotation.some(v=>Math.abs(v)>0.1));return moving.map(j=>`${j.joint}: ${j.rotation.map(v=>Math.round(v)+'°').join(' / ')}`)}

/** Rigid anatomical segment in the common source CT physical coordinate frame.
 * Matrices map posed physical millimetres back into the original acquisition.
 * Segment bounds must be supplied from actual segmentation, never inferred from projection names.
 */
export type PhysicalPoint=readonly [number,number,number];
export interface RegisteredSegment { id:string; joint:PatientJoint; pivotMm:PhysicalPoint; boundsMm:{min:PhysicalPoint;max:PhysicalPoint}; }
export function inverseJointPoint(point:PhysicalPoint,pivot:PhysicalPoint,rotation:PhysicalPoint):[number,number,number] {
 const [a,b,c]=rotation.map(v=>v*Math.PI/180);
 const x=point[0]-pivot[0],y=point[1]-pivot[1],z=point[2]-pivot[2];
 // Inverse of Rz Ry Rx, in physical units.
 const x1=Math.cos(c)*x+Math.sin(c)*y,y1=-Math.sin(c)*x+Math.cos(c)*y;
 const x2=Math.cos(b)*x1-Math.sin(b)*z,z2=Math.sin(b)*x1+Math.cos(b)*z;
 return [x2+pivot[0],Math.cos(a)*y1+Math.sin(a)*z2+pivot[1],-Math.sin(a)*y1+Math.cos(a)*z2+pivot[2]];
}
export function registeredSegmentSampler(segment:RegisteredSegment,rotation:PhysicalPoint,spacing:PhysicalPoint,sample:(x:number,y:number,z:number)=>number){
 if(!spacing.every(v=>Number.isFinite(v)&&v>0)||!segment.pivotMm.every(Number.isFinite)||!rotation.every(Number.isFinite)||!segment.boundsMm.min.every((v,i)=>Number.isFinite(v)&&Number.isFinite(segment.boundsMm.max[i])&&v<=segment.boundsMm.max[i]))throw Error('Invalid physical segment registration');
 return (x:number,y:number,z:number)=>{
  const p=inverseJointPoint([x*spacing[0],y*spacing[1],z*spacing[2]],segment.pivotMm,rotation);
  if(p.some((v,i)=>v<segment.boundsMm.min[i]-1e-7||v>segment.boundsMm.max[i]+1e-7))return -1000;
  return sample(Math.round(p[0]/spacing[0]),Math.round(p[1]/spacing[1]),Math.round(p[2]/spacing[2]));
 };
}

/** A registered segment can carry parent transforms, ordered root-to-leaf.
 * Each pivot is expressed in the original CT frame. Undo ancestors first,
 * then the child's local transform. No segmentation is fabricated.
 */
export interface SegmentJointPose {pivotMm:PhysicalPoint;rotation:PhysicalPoint}
export function inverseJointChain(point:PhysicalPoint,chain:readonly SegmentJointPose[]):PhysicalPoint{
 let p=point;
 for(const joint of chain)p=inverseJointPoint(p,joint.pivotMm,joint.rotation);
 return p;
}
