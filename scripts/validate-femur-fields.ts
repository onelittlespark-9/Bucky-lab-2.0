import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {decodeRegionalMesh,withRegionalEnvelope,poseRegionalMesh,type RegionalRegistration} from '../src/core/regional-mesh';
import {buildSoftTissueEnvelope} from '../src/core/soft-tissue-envelope';
import {assessFemurCapture,femurFieldTarget,femurStartingY} from '../src/core/femur-fields';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';
import {regionalDetectorCm} from '../src/core/detector-workspace';
import {receptorPoint} from '../src/core/room-surface-projection';
import {intersection} from '../src/core/manual-exposure';
import {projectElbow,type ElbowSettings,type ElbowModel} from '../src/core/mesh-elbow';
import {surfaceTopology} from './pelvis-shared-candidate';
import {examiner,ripple,minReceptorZ,outlineArea} from './limb-surface-checks';

const file=await readFile('public/anatomy/regional/femur.bin');
const registration=JSON.parse(await readFile('public/anatomy/regional/femur.json','utf8')) as RegionalRegistration;
const raw={...decodeRegionalMesh(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength) as ArrayBuffer),registration};
const model=withRegionalEnvelope(raw),shell=model.positions.subarray(raw.positions.length);
assert.deepEqual(model.positions.subarray(0,raw.positions.length),raw.positions);
assert.deepEqual(model.layers.subarray(0,raw.layers.length),raw.layers);
const topology=surfaceTopology(shell);
assert.equal(topology.components,1);
assert.ok(topology.triangles<55000);
const contains=examiner(shell);
let inside=0;
for(let t=0;t<raw.layers.length;t++)if(raw.layers[t]<raw.boneCount)for(let i=t*9;i<t*9+9;i+=3){
 assert.ok(contains(raw.positions[i],raw.positions[i+1]+.0001871,raw.positions[i+2]+.0002789));
 inside++;
}
const original=buildSoftTissueEnvelope(raw.positions,raw.layers,6);
const beforePositions=new Float32Array(raw.positions.length+original.length),beforeLayers=new Uint16Array(raw.layers.length+original.length/9);
beforePositions.set(raw.positions);beforePositions.set(original,raw.positions.length);
beforeLayers.set(raw.layers);beforeLayers.fill(raw.structures,raw.layers.length);
const before={...model,positions:beforePositions,layers:beforeLayers};
const bone=registration.bones.indexOf('ta2-1360.l');
const dummy:ElbowModel={triangles:[],medial:[0,0,0],lateral:[1,0,0]};
console.log({topology,boneVerticesContained:inside});
for(const projection of RADIOGRAPHIC_POSITIONS.filter(p=>p.region==='Femur')){
 const [w,h]=regionalDetectorCm(projection).map(x=>x*10);
 assert.deepEqual([w,h],[350,430]);
 const field={x:0,y:0,width:w,height:h};
 const {sidCm,kVp,mAs}=projection.exposure,tubeAngleDeg=projection.tubeAngleDeg;
 const camera={sidMm:sidCm*10,sourceDistanceMm:sidCm*10,tubeAngleDeg,detectorWidthMm:w,detectorHeightMm:h,beam:projection.beam,field};
 for(const rotation of [-15,0,15]){
  const pose=(m:typeof model,y:number)=>poseRegionalMesh(m,'Femur',projection.projection,rotation,0,y);
  const full=pose(model,0),old=pose(before,0);
  const beforeShell=old.positions.subarray(raw.positions.length),afterShell=full.positions.subarray(raw.positions.length);
  const p95=[ripple(beforeShell),ripple(afterShell)],areaRatio=outlineArea(afterShell)/outlineArea(beforeShell);
  if(projection.projection==='Lateral')assert.ok(p95[1]<.2*p95[0],'Suppress grid steps through the lateral shaft');
  assert.ok(areaRatio>.94&&areaRatio<1.04);
  const projected=(p:typeof full,i:number)=>{
   const [x,y]=receptorPoint([p.positions[i],p.positions[i+1],p.positions[i+2]],camera);return [x+w/2,h/2-y];
  };
  let low=Infinity,high=-Infinity;
  for(let t=0;t<raw.layers.length;t++)if(raw.layers[t]===bone)for(let i=t*9;i<t*9+9;i+=3){
   const [,y]=projected(full,i);low=Math.min(low,y);high=Math.max(high,y);
  }
  assert.ok(low<0&&high>h&&high-low>h+45,'A single default exposure cannot cover the whole bone');
  const outcomes=(['proximal','distal'] as const).map(part=>{
   const y=femurStartingY(part),m=pose(model,y),target=femurFieldTarget(m,registration.bones,part,w,h,sidCm,tubeAngleDeg);
   assert.ok(target);
   assert.deepEqual(assessFemurCapture(target.field,field,w,h),{status:'fits',edges:[]},JSON.stringify({part,field:target.field}));
   const clearance=minReceptorZ(m.positions.subarray(raw.positions.length),w,h);
   assert.ok(clearance>=.249);
   return {part,y,m,target,clearance};
  });
  const [p,d]=outcomes;
  assert.ok(Math.abs(p.target.overlap[0]-p.y-d.target.overlap[0]+d.y)<.0001);
  assert.ok(p.target.overlap[1]-p.target.overlap[0]>100);
  let overlapCount=0;
  for(let t=0;t<raw.layers.length;t++)if(raw.layers[t]===bone)for(let i=t*9;i<t*9+9;i+=3){
   const sourceY=full.positions[i+1],visible=outcomes.map(o=>{
    const [x,y]=projected(o.m,i);return x>=0&&x<w&&y>=0&&y<h;
   });
   assert.ok(visible.some(Boolean));
   if(sourceY>=p.target.overlap[0]-p.y&&sourceY<=p.target.overlap[1]-p.y){assert.deepEqual(visible,[true,true]);overlapCount++;}
  }
  assert.ok(overlapCount>100);
  if(rotation===0){
   const s:ElbowSettings={field,view:'AP',rotation,flexion:0,patientX:0,patientY:0,sidCm,kVp,mAs,tubeAngleDeg};
   if(projection.id==='femur-ap'){
    const halfRow={x:0,y:25.5,width:w,height:379};
    assert.ok(intersection(halfRow,d.target.field)>=d.target.field.width*d.target.field.height-1e-6,'Old continuous coverage would enable saving');
    assert.deepEqual(assessFemurCapture(d.target.field,halfRow,w,h),{status:'jaw-cutoff',edges:['bottom']});
    assert.deepEqual(assessFemurCapture(d.target.field,{...halfRow,y:25,height:380},w,h),{status:'fits',edges:[]});
    const r=projectElbow(dummy,{...s,field:halfRow,patientY:d.y},d.m,{width:w,height:h});
    assert.ok(r.fieldMask.slice(403*w,404*w).every(n=>n===1));
    assert.ok(r.fieldMask.slice(404*w,405*w).every(n=>n===0));
   }
   const moved=femurFieldTarget(pose(model,240),registration.bones,'distal',w,h,sidCm,tubeAngleDeg);
   assert.ok(moved);
   assert.deepEqual(assessFemurCapture(moved.field,field,w,h).status,'off-detector');
   for(const outcome of outcomes){
    const exposure=projectElbow(dummy,{...s,patientY:outcome.y},outcome.m,{width:w,height:h});
    const masked=projectElbow(dummy,{...s,patientY:outcome.y,field:{...field,height:65}},outcome.m,{width:w,height:h});
    assert.ok(exposure.lineIntegral.reduce((n,v)=>n+Number(v>.5),0)>10000);
    assert.ok(masked.lineIntegral.slice(65*w).every(x=>x===0));
   }
  }
  console.log(projection.id,{rotation,span:high-low,p95,areaRatio,overlapCount,overlapMm:p.target.overlap[1]-p.target.overlap[0],coverage:outcomes.map(o=>[o.clearance,o.target.field])});
 }
}
