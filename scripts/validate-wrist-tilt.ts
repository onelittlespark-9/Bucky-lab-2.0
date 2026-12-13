import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decodeRegionalMesh,poseRegionalMesh,withRegionalEnvelope,type RegionalRegistration} from '../src/core/regional-mesh';
import {supportMeshOnTable} from '../src/core/mesh-table-support';
import {projectElbow,type ElbowSettings,type PosedElbow} from '../src/core/mesh-elbow';
import {SUPPORTED_WRIST_TILT as RANGE} from '../src/core/wrist-tilt';
import {examiner} from './limb-surface-checks';

const equipment={detectorWidthMm:180,detectorHeightMm:240,beam:'vertical' as const};
const detector={width:180,height:240},dummy={triangles:[],medial:[0,0,0] as [number,number,number],lateral:[1,0,0] as [number,number,number]};
const names=['ta2-1210.l','ta2-1230.l','ta2-1250.l','ta2-1252.l','ta2-1253.l','ta2-1254.l','ta2-1255.l','ta2-1257.l','ta2-1258.l','ta2-1259.l'];
function jointSamples(pose:PosedElbow,layers:number[]){
 const coords=layers.map(()=>[] as number[]);
 for(let i=0;i<pose.layers.length;i++){
  const j=layers.indexOf(pose.layers[i]);
  if(j>=0)coords[j].push(...pose.positions.subarray(i*9,i*9+9));
  if(pose.layers[i]>=pose.boneCount!)break;
 }
 const solids=coords.map(v=>examiner(Float32Array.from(v)));
 const opposite=(i:number)=>i<2?solids.slice(2):solids.slice(0,2);
 let overlap=0;
 for(let i=0;i<coords.length;i++){
  const p=coords[i], other=opposite(i);
  for(let t=0;t<p.length;t+=9){
   for(const at of [t,t+3,t+6])overlap+=Number(other.some(test=>test(p[at],p[at+1]+.0001871,p[at+2]+.0002789)));
   overlap+=Number(other.some(test=>test((p[t]+p[t+3]+p[t+6])/3,(p[t+1]+p[t+4]+p[t+7])/3+.0001871,(p[t+2]+p[t+5]+p[t+8])/3+.0002789)));
  }
 }
 // A near source vertex pair is one check against solving overlap
 // by pulling the scaphoid away from the radius.
 const [radius,,scaphoid]=coords;
 let nearby=false;
 for(let a=0;a<radius.length&&!nearby;a+=3)
  for(let b=0;b<scaphoid.length&&!nearby;b+=3){
   const x=radius[a]-scaphoid[b],y=radius[a+1]-scaphoid[b+1],z=radius[a+2]-scaphoid[b+2];
   nearby=x*x+y*y+z*z<1.5**2;
  }
 return {overlap,nearby};
}
function exposedBoneSamples(pose:PosedElbow,native:ReturnType<typeof decodeRegionalMesh>){
 const inside=examiner(pose.positions.subarray(native.positions.length));
 let outside=0;
 for(let i=0;i<native.layers.length&&native.layers[i]<native.boneCount;i++){
  for(let j=i*9;j<i*9+9;j+=3)
   outside+=Number(!inside(pose.positions[j],pose.positions[j+1]+.0001871,pose.positions[j+2]+.0002789));
 }
 return outside;
}
for(const region of ['Hand','Wrist'] as const){
 const root='public/anatomy/regional/'+region.toLowerCase();
 const registration=JSON.parse(readFileSync(root+'.json','utf8')) as RegionalRegistration;
 const source=decodeRegionalMesh(Uint8Array.from(readFileSync(root+'.bin')).buffer);
 const raw={...source,registration},mesh=withRegionalEnvelope(raw);
 const hinge=registration.hinge!,layers=names.map(name=>registration.bones.indexOf(name));
 assert.ok(layers.every(n=>n>=0),'Keep the actual radius, ulna and eight source carpals');
 const oldPivot=hinge.pivot.map((v,i)=>v-8.663147274*hinge.distalDirection[i]) as typeof hinge.pivot;
 const rawPose=(angle:number,pivot=hinge.pivot)=>poseRegionalMesh(raw,region,'PA',0,0,0,angle,hinge.distalLayers,pivot,hinge.axis,hinge.distalDirection);
 const posed=(view:string,angle:number,pivot=hinge.pivot)=>supportMeshOnTable(poseRegionalMesh(mesh,region,view,0,0,0,angle,hinge.distalLayers,pivot,hinge.axis,hinge.distalDirection),equipment).pose;
 const oldLower=jointSamples(rawPose(-35,oldPivot),layers).overlap;
 const oldUpper=jointSamples(rawPose(60,oldPivot),layers).overlap;
 const oldUpperSkin=exposedBoneSamples(posed('PA',60,oldPivot),source);
 assert.ok(oldLower>200&&oldUpper>500&&oldUpperSkin>500,'Baseline must reproduce overlap and visible bone breach');
 assert.deepEqual(rawPose(0).positions,rawPose(0,oldPivot).positions,'Neutral native geometry must stay identical');
 for(let angle=RANGE.min;angle<=RANGE.max;angle++){
  const {overlap,nearby}=jointSamples(rawPose(angle),layers);
  assert.equal(overlap,0,region+' overlap at '+angle+'°');
  assert.ok(nearby,region+' radius–scaphoid adjacency at '+angle+'°');
  if(angle%5===0)assert.equal(exposedBoneSamples(posed('PA',angle),source),0,region+' skin breach at '+angle+'°');
 }
 const view=region==='Wrist'?'Lateral':'Oblique';
 for(const angle of [RANGE.min,RANGE.max])assert.equal(exposedBoneSamples(posed(view,angle),source),0);
 const settings:ElbowSettings={view:'AP',rotation:0,flexion:RANGE.min,patientX:0,patientY:0,kVp:region==='Wrist'?55:52,mAs:2,sidCm:110,
  field:{x:0,y:0,...detector},detector:{seed:1,grid:false,quantumNoise:false}};
 const [before,after]=[posed(view,RANGE.min,oldPivot),posed(view,RANGE.min)].map(q=>projectElbow(dummy,settings,q,detector));
 assert.deepEqual(after.fieldMask,before.fieldMask);
 const changed=after.lineIntegral.reduce((n,v,i)=>n+Number(Math.abs(v-before.lineIntegral[i])>.01),0);
 assert.ok(changed>1000,region+' actual primary rays must follow the new wrist hinge');
 console.log(region,{oldLower,oldUpper,oldUpperSkin,checkedAngles:RANGE.max-RANGE.min+1,changed});
}
