import {inverseJointChain,poseToJointTransforms} from './articulated-patient';
import type{PatientVolume}from'./volume';
import type{CaseProvenance}from'./cases';

export interface SimulatedPathology{id:string;label:string;category:string;targetRegion:string;parameters:Record<string,unknown>;provenance:{kind:'simulated';method:string}}
export interface TeachingVolume{source:PatientVolume;provenance:CaseProvenance;pathologies:SimulatedPathology[];huAt(x:number,y:number,z:number):number}
export type VoxelTransform=(hu:number,x:number,y:number,z:number)=>number;

export function createTeachingVolume(source:PatientVolume,provenance:CaseProvenance='real-source',transforms:VoxelTransform[]=[],pathologies:SimulatedPathology[]=[]):TeachingVolume{
 const[nx,ny,nz]=source.manifest.dimensions;
 return{source,provenance,pathologies,huAt(x,y,z){if(x<0||y<0||z<0||x>=nx||y>=ny||z>=nz)return-1000;let hu=source.hu[(z*ny+y)*nx+x]??-1000;for(const transform of transforms)hu=transform(hu,x,y,z);return hu}}
}

export function sphericalHuTransform(center:[number,number,number],radius:number,targetHu:number):VoxelTransform{
 const[cx,cy,cz]=center;const r2=radius*radius;
 return(hu,x,y,z)=>((x-cx)**2+(y-cy)**2+(z-cz)**2<=r2?targetHu:hu)
}

/** Registered label volume: zero is stationary anatomy; positive labels identify movable
 * tissue segments. The mask and HU array must share the exact source voxel grid.
 * The caller must supply measured pivots and source-coordinate rotations, not rig guesses.
 */
export interface AttenuationSegment {
 label:number;
 chain:readonly import('./articulated-patient').SegmentJointPose[];
}
export function poseTeachingVolume(base:TeachingVolume,labels:Uint16Array,segments:readonly AttenuationSegment[]):TeachingVolume{
 const [nx,ny,nz]=base.source.manifest.dimensions,[sx,sy,sz]=base.source.manifest.spacingMm;
 if(labels.length!==nx*ny*nz)throw Error('Attenuation labels do not match source volume');
 const known=new Set<number>();
 for(const segment of segments){
  if(!Number.isInteger(segment.label)||segment.label<=0||segment.label>65535||known.has(segment.label)||!segment.chain.length||!segment.chain.every(j=>j.pivotMm.every(Number.isFinite)&&j.rotation.every(Number.isFinite)))throw Error('Invalid registered attenuation segment');
  known.add(segment.label);
 }
 for(const label of labels)if(label!==0&&!known.has(label))throw Error('Unregistered attenuation label '+label);
 const index=(x:number,y:number,z:number)=>x<0||y<0||z<0||x>=nx||y>=ny||z>=nz?-1:(z*ny+y)*nx+x;
 // Precompute inverse affine mapping once per segment, not per ray sample.
 const mappings=segments.map(segment=>{
  const origin=inverseJointChain([0,0,0],segment.chain);
  const basis=([ [sx,0,0],[0,sy,0],[0,0,sz] ] as [number,number,number][]).map(p=>inverseJointChain(p,segment.chain).map((v,i)=>v-origin[i]));
  return {label:segment.label,origin,basis};
 });
 return {...base,huAt(x,y,z){
  const i=index(x,y,z);
  let hu=i>=0&&labels[i]===0?base.huAt(x,y,z):-1000;
  for(const m of mappings){
   const a=Math.round((m.origin[0]+m.basis[0][0]*x+m.basis[1][0]*y+m.basis[2][0]*z)/sx);
   const b=Math.round((m.origin[1]+m.basis[0][1]*x+m.basis[1][1]*y+m.basis[2][1]*z)/sy);
   const c=Math.round((m.origin[2]+m.basis[0][2]*x+m.basis[1][2]*y+m.basis[2][2]*z)/sz);
   const k=index(a,b,c);
   if(k>=0&&labels[k]===m.label)hu=Math.max(hu,base.huAt(a,b,c));
  }
  return hu;
 }};
}

/** A source-specific registration describes the neutral source joint frame and
 * the mapping from the displayed rig's Euler coordinates into CT coordinates.
 * No fallback masks or guessed pivot locations are permitted.
 */
export interface RegisteredPoseSegment {
 label:number;
 joints:readonly {joint:import('./articulated-patient').PatientJoint; pivotMm:import('./articulated-patient').PhysicalPoint; sourceRotation:import('./articulated-patient').PhysicalPoint; axisMap:readonly [number,number,number]}[];
}
export interface RegisteredPoseData {labels:Uint16Array;segments:readonly RegisteredPoseSegment[]}
export function createAcquisitionTeachingVolume(base:TeachingVolume,pose:import('./radiographic-positions').FullBodyPose,registration?:RegisteredPoseData):TeachingVolume{
 if(!registration)return base;
 const transforms=new Map(poseToJointTransforms(pose).map(t=>[t.joint,t.rotation]));
 const segments=registration.segments.map(segment=>({label:segment.label,chain:segment.joints.map(j=>{
  if(j.joint==='root')throw Error('Root rotation belongs to acquisition geometry');
  const angles=transforms.get(j.joint);
  if(!angles||new Set(j.axisMap.map(Math.abs)).size!==3||!j.axisMap.every(a=>Number.isInteger(a)&&Math.abs(a)>=1&&Math.abs(a)<=3)||!j.sourceRotation.every(Number.isFinite))throw Error('Invalid joint coordinate registration');
  const rotation=j.axisMap.map((axis,i)=>Math.sign(axis)*(angles[Math.abs(axis)-1]-j.sourceRotation[Math.abs(axis)-1])) as [number,number,number];
  return {pivotMm:j.pivotMm,rotation};
 })}));
 return poseTeachingVolume(base,registration.labels,segments);
}
