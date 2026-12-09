import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {ELBOW_MAX_SHARED_FLEXION_DEG,ELBOW_PLANE_CLEARANCE_MM,elbowDetectorRotationLimits} from '../src/core/elbow-detector-clearance';
import {decodePackedElbow,elbowEnvelopeDisplay,poseElbowWithEnvelope,projectElbow,type ElbowSettings,type PosedElbow} from '../src/core/mesh-elbow';

const model=decodePackedElbow(Uint8Array.from(await readFile('public/anatomy/regional/elbow-left.bin')).buffer);
const field={x:34,y:23,width:228,height:190};
const nearest=(p:Float32Array)=>p.reduce((z,v,i)=>i%3===2?Math.min(z,v):z,Infinity);
// Exercise both signs and refusal when even the neutral position fails,
// independently of the asymmetric source mesh.
const point=(y:number,z:number)=>({positions:Float32Array.of(0,y,z)} as PosedElbow);
assert.deepEqual(elbowDetectorRotationLimits(point(200,100)),{min:-45,max:29,clearsAtNeutral:true});
assert.deepEqual(elbowDetectorRotationLimits(point(-200,100)),{min:-29,max:45,clearsAtNeutral:true});
assert.equal(elbowDetectorRotationLimits(point(0,0)).clearsAtNeutral,false);

for(const view of ['AP','Lateral'] as const){
 let changed=0;
 for(const flexion of [0,15,30,60,90,95,ELBOW_MAX_SHARED_FLEXION_DEG]){
  const setup:ElbowSettings={view,flexion,rotation:0,patientX:0,patientY:0,kVp:57,mAs:3,sidCm:110,tubeAngleDeg:15,field,detector:{grid:false,seed:1}};
  const neutral=poseElbowWithEnvelope(model,setup,'interpolated');
  const bounds=elbowDetectorRotationLimits(neutral);
  assert.ok(bounds.clearsAtNeutral&&bounds.min<=0&&bounds.max>=0);
  const {min,max}=bounds;
  // Check the two extremes, intermediate dial positions and the first
  // excluded whole degree against independently re-posed source geometry.
  const settingsAt=(rotation:number,patientX=0,patientY=0)=>({...setup,rotation,patientX,patientY});
  for(const requested of new Set([-45,Math.min(0,min+1),0,Math.max(0,max-1),45])){
   const used=Math.max(min,Math.min(max,requested));
   if(requested!==used)changed++;
   for(const [x,y] of [[0,0],[35,-20]]){
    const pose=poseElbowWithEnvelope(model,settingsAt(used,x,y),'interpolated');
    assert.ok(nearest(pose.positions)>=ELBOW_PLANE_CLEARANCE_MM-.0001,view+' '+flexion+'°/'+used+'° clips');
   }
  }
  if(min>-45)assert.ok(nearest(poseElbowWithEnvelope(model,settingsAt(min-1),'interpolated').positions)<ELBOW_PLANE_CLEARANCE_MM);
  if(max<45)assert.ok(nearest(poseElbowWithEnvelope(model,settingsAt(max+1),'interpolated').positions)<ELBOW_PLANE_CLEARANCE_MM);
  if(view==='Lateral'&&flexion===90){
   assert.equal(max,17);
   const previous=poseElbowWithEnvelope(model,settingsAt(45),'interpolated'),accepted=poseElbowWithEnvelope(model,settingsAt(max),'interpolated');
   assert.ok(nearest(previous.positions)<-150,'Must reproduce the measured source crossing');
   assert.equal(nearest(elbowEnvelopeDisplay(accepted,1).skin.positions),nearest(accepted.positions));
   const before=projectElbow(model,settingsAt(45),previous),after=projectElbow(model,settingsAt(max),accepted);
   assert.deepEqual(after.fieldMask,before.fieldMask);
   assert.notDeepEqual(after.lineIntegral,before.lineIntegral);
   assert.ok(after.lineIntegral.some(v=>v>.15));
   console.log({rejectedRotation:45,rejectedNearestMm:nearest(previous.positions),acceptedRotation:max,newNearestMm:nearest(accepted.positions)});
  }
 }
 assert.ok(view==='AP'?changed===0:changed>=6);
 console.log(view+' elbow: seven source bends verified with detector-plane limits');
}
