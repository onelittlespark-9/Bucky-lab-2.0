import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decodeRegionalMesh,poseRegionalMesh,withRegionalEnvelope,type RegionalRegistration} from '../src/core/regional-mesh';
import {nearestSkinInFootprint} from '../src/core/lateral-detector-contact';
import {MESH_TABLE_MARGIN_MM,supportMeshOnTable} from '../src/core/mesh-table-support';
import {detectorHousing,roomTabletop} from '../src/core/room-geometry';
import {projectElbow,type ElbowSettings} from '../src/core/mesh-elbow';

const root='public/anatomy/regional/knee';
const registration=JSON.parse(readFileSync(root+'.json','utf8')) as RegionalRegistration;
assert.equal(registration.region,'Knee');
const mesh=withRegionalEnvelope({...decodeRegionalMesh(Uint8Array.from(readFileSync(root+'.bin')).buffer),registration});
const hinge=registration.hinge!;
assert.ok(hinge.distalLayers.length);
const g={beam:'vertical' as const,detectorWidthMm:240,detectorHeightMm:300};
const housing=detectorHousing(g),table=roomTabletop(g,false);
const raw=(view:string,rotation:number,flexion:number,x=0,y=0)=>poseRegionalMesh(mesh,'Knee',view,rotation,x,y,flexion,hinge.distalLayers,hinge.pivot,hinge.axis,hinge.distalDirection);
const clearance=(pose:ReturnType<typeof raw>,box:typeof housing)=>(nearestSkinInFootprint(pose.positions,box)?.[2]??Infinity)-box.centre[2]-box.size[2]/2;

for(const [view,neutral] of [['AP',0],['Lateral',25]] as const){
 assert.equal(supportMeshOnTable(raw(view,0,neutral),g).correctionMm,0);
}
let checks=0;
for(const view of ['AP','Lateral'])for(const y of [-100,0,100])for(const x of [-75,0,75])
for(const rotation of [-45,0,45])for(const flexion of [0,25,60,110]){
 const base=raw(view,rotation,flexion,x,y),{pose,correctionMm}=supportMeshOnTable(base,g);
 const expected=Math.max(0,MESH_TABLE_MARGIN_MM-Math.min(clearance(base,housing),clearance(base,table)));
 assert.ok(Math.abs(correctionMm-expected)<1e-8);
 if(!expected)assert.equal(pose,base);
 else {
  assert.ok(clearance(pose,housing)>=MESH_TABLE_MARGIN_MM-.001);
  assert.ok(clearance(pose,table)>=MESH_TABLE_MARGIN_MM-.001);
  assert.equal(pose.layers,base.layers);
  assert.equal(pose.colours,base.colours);
  for(let i=0;i<pose.positions.length;i+=3){
   assert.equal(pose.positions[i],base.positions[i]);
   assert.equal(pose.positions[i+1],base.positions[i+1]);
   assert.ok(Math.abs(pose.positions[i+2]-base.positions[i+2]-expected)<.001);
  }
 }
 checks++;
}

for(const [view,rotation,flexion,expectedHousing] of [['AP',0,60,true],['Lateral',-45,25,false]] as const){
 const before=raw(view,rotation,flexion),{pose,correctionMm}=supportMeshOnTable(before,g);
 assert.ok(correctionMm>4);
 assert.equal(clearance(before,housing)<0,expectedHousing);
 assert.ok(clearance(before,table)<0);
 const settings:ElbowSettings={view:'AP',flexion:0,rotation,patientX:0,patientY:0,kVp:63,mAs:4,sidCm:110,
  field:{x:20,y:15,width:200,height:270},detector:{grid:false,seed:2,quantumNoise:false}};
 const dummy={triangles:[],medial:[0,0,0] as [number,number,number],lateral:[1,0,0] as [number,number,number]};
 const receptor={width:240,height:300};
 const a=projectElbow(dummy,settings,before,receptor),b=projectElbow(dummy,settings,pose,receptor);
 assert.deepEqual(a.fieldMask,b.fieldMask);
 const changed=b.lineIntegral.reduce((n,v,i)=>n+Number(Math.abs(v-a.lineIntegral[i])>.01),0);
 assert.ok(changed>200,'Moving the posed leg must also change the real X-ray');
 console.log(view,{before:[clearance(before,housing),clearance(before,table)],after:[clearance(pose,housing),clearance(pose,table)],correctionMm,changed});
}
const off=raw('AP',0,60,2000);
assert.equal(supportMeshOnTable(off,g).pose,off);
assert.equal(supportMeshOnTable(raw('AP',0,60),{...g,beam:'horizontal'}).correctionMm,0);
console.log('Verified shared knee/table contact across',checks,'poses');
