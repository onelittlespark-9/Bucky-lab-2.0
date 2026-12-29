import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decodeRegionalMesh,poseRegionalMesh,withRegionalEnvelope,type RegionalRegistration} from '../src/core/regional-mesh';
import {MESH_TABLE_MARGIN_MM,seatLongLimbOnTable} from '../src/core/mesh-table-support';
import {detectorHousing,roomTabletop} from '../src/core/room-geometry';
import {nearestSkinInFootprint} from '../src/core/lateral-detector-contact';
import {projectElbow,type ElbowSettings,type ElbowModel} from '../src/core/mesh-elbow';
import {lowerLegJointBounds,lowerLegEndCoverage} from '../src/core/lower-leg-joint-coverage';
const path='public/anatomy/regional/tibia-fibula';
const registration=JSON.parse(readFileSync(path+'.json','utf8')) as RegionalRegistration;
assert.equal(registration.region,'Tibia/fibula');
const mesh=withRegionalEnvelope({...decodeRegionalMesh(Uint8Array.from(readFileSync(path+'.bin')).buffer),registration});
const g={detectorWidthMm:350,detectorHeightMm:430,beam:'vertical' as const};
const field={x:0,y:0,width:350,height:430},receptor={width:350,height:430};
const dummy:ElbowModel={triangles:[],medial:[0,0,0],lateral:[0,0,0]};
const parts=[detectorHousing(g),roomTabletop(g,false)];
const clearance=(p:ReturnType<typeof poseRegionalMesh>)=>Math.min(...parts.map(s=>(nearestSkinInFootprint(p.positions,s)?.[2]??Infinity)-s.centre[2]-s.size[2]/2));
let tested=0;
for(const view of ['AP','Lateral']){
 for(const yaw of [-45,-25,0,25,45])for(const x of [-100,0,100])for(const y of [-100,6,100]){
  const p=poseRegionalMesh(mesh,'Tibia/fibula',view,yaw,x,y),corrected=seatLongLimbOnTable(p,g);
  const base=clearance(p);
  assert.ok(Number.isFinite(base));
  assert.ok(Math.abs(clearance(corrected.pose)-MESH_TABLE_MARGIN_MM)<.001);
  assert.equal(corrected.pose.layers,p.layers);
  for(let i=0;i<p.positions.length;i+=3){
   assert.equal(corrected.pose.positions[i],p.positions[i]);assert.equal(corrected.pose.positions[i+1],p.positions[i+1]);
   if(Math.abs(corrected.pose.positions[i+2]-p.positions[i+2]-corrected.correctionMm)>.00015)throw Error('Inconsistent shared seating');
  }
  tested++;
 }
 const p=poseRegionalMesh(mesh,'Tibia/fibula',view,0,0,6),q=seatLongLimbOnTable(p,g).pose;
 assert.ok(clearance(p)>7);
 const settings:ElbowSettings={view:'AP',flexion:0,rotation:0,patientX:0,patientY:6,kVp:60,mAs:4,sidCm:110,field,detector:{grid:false,quantumNoise:false}};
 const before=projectElbow(dummy,settings,p,receptor),after=projectElbow(dummy,settings,q,receptor);
 assert.deepEqual(after.fieldMask,before.fieldMask);
 const changed=after.lineIntegral.reduce((n,v,i)=>n+Number(Math.abs(v-before.lineIntegral[i])>.01),0);
 assert.ok(changed>1000);
 const ends=lowerLegJointBounds(q,registration.bones,350,430,1100,0)!;
 const coverage=[ends.knee,ends.ankle].map(end=>lowerLegEndCoverage(end,field,350,430));
 console.log(view,{clearance:[clearance(p),clearance(q)],changed,coverage});
 const off=poseRegionalMesh(mesh,'Tibia/fibula',view,0,2000,0);
 assert.equal(seatLongLimbOnTable(off,g).pose,off);
 assert.equal(seatLongLimbOnTable(p,{...g,beam:'horizontal'}).pose,p);
}
console.log('Lower-leg support checked across',tested,'reachable poses');
