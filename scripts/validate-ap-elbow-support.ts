import {INBOARD_RECEPTOR_MARKER_PLACES,exposedReceptorMarker} from '../src/core/receptor-marker';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decodePackedElbow,poseElbowWithEnvelope,projectElbow,ELBOW_PIXELS,type ElbowSettings} from '../src/core/mesh-elbow';
import {elbowDetectorRotationLimits} from '../src/core/elbow-detector-clearance';
import {seatApElbowOnTable} from '../src/core/mesh-table-support';
import {detectorHousing,roomTabletop} from '../src/core/room-geometry';
import {nearestSkinInFootprint} from '../src/core/lateral-detector-contact';
const m=decodePackedElbow(new Uint8Array(readFileSync('public/anatomy/regional/elbow-left.bin')).buffer);
const geom={beam:'vertical' as const,detectorWidthMm:ELBOW_PIXELS.width,detectorHeightMm:ELBOW_PIXELS.height};
const supports=[detectorHousing(geom),roomTabletop(geom,false)];
const depth=(p:Float32Array)=>p.reduce((a,v,i)=>i%3===2?Math.min(a,v):a,Infinity);
const clearance=(p:Float32Array)=>Math.min(...supports.flatMap(s=>{
 const near=nearestSkinInFootprint(p,s);
 return near?[near[2]-s.centre[2]-s.size[2]/2]:[];
}));
const settings:ElbowSettings={view:'AP',flexion:0,rotation:0,patientX:0,patientY:0,kVp:57,mAs:3,sidCm:110,tubeAngleDeg:0,field:{x:20,y:20,width:260,height:200},detector:{grid:false,seed:1,quantumNoise:false}};
let exact=0,guarded=0;
for(const flexion of [0,35,90,130]){
 const neutral=poseElbowWithEnvelope(m,{...settings,flexion});
 const limits=elbowDetectorRotationLimits(neutral);
 assert.ok(limits.clearsAtNeutral);
 for(const rotation of [limits.min,0,limits.max])for(const [patientX,patientY] of [[0,0],[100,100],[-100,-100],[-130,30],[130,-30]]){
  const raw=poseElbowWithEnvelope(m,{...settings,flexion,rotation,patientX,patientY});
  const out=seatApElbowOnTable(raw,geom);
  const current=clearance(out.pose.positions);
  assert.ok(current>=.2499&&depth(out.pose.positions)>=.2499);
  if(Number.isFinite(current)){
   if(Math.abs(current-.25)<.0001)exact++;
   else{
    assert.ok(Math.abs(depth(out.pose.positions)-.25)<.0001);
    guarded++;
   }
  }
  assert.equal(out.pose.layers,raw.layers);
  assert.equal(out.pose.colours,raw.colours);
  for(let i=0;i<raw.positions.length;i++)if(i%3!==2)assert.equal(out.pose.positions[i],raw.positions[i]);
  if(flexion===0&&!rotation&&!patientX&&!patientY){
   assert.ok(Math.abs(clearance(raw.positions)-44.9568)<.001);
   assert.ok(Math.abs(out.correctionMm+44.7068)<.001);
   const old=projectElbow(m,settings,raw),image=projectElbow(m,settings,out.pose);
   assert.deepEqual(old.fieldMask,image.fieldMask);
   const changed=old.lineIntegral.reduce((n,v,i)=>n+(Math.abs(v-image.lineIntegral[i])>.01?1:0),0);
   assert.ok(changed>4000,'Shared position must move sampled paths, not just the visual arm');
   for(const receptorMarker of INBOARD_RECEPTOR_MARKER_PLACES){
    const marked=projectElbow(m,{...settings,receptorMarker},out.pose);
    const mask=exposedReceptorMarker(receptorMarker,image.width,image.height,marked.fieldMask);
    assert.equal(marked.markerSamples,72);
    assert.ok(mask?.mask.every((v,i)=>!v||image.lineIntegral[i]===0),'The inboard marker must stay clear of default AP anatomy');
   }
   console.log({before:clearance(raw.positions),after:current,changed});
  }
 }
}
assert.ok(exact>20&&guarded>0,'Finite support contact and an independent safety bound are both exercised');
const off=poseElbowWithEnvelope(m,{...settings,patientX:2000});
assert.equal(seatApElbowOnTable(off,geom).pose,off);
assert.equal(seatApElbowOnTable(off,{...geom,beam:'horizontal'}).pose,off);
console.log({exact,guarded});
