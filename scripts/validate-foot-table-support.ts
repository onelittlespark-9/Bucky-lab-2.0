import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decodeRegionalMesh,poseRegionalMesh,withRegionalEnvelope,type RegionalRegistration} from '../src/core/regional-mesh';
import {nearestSkinInFootprint} from '../src/core/lateral-detector-contact';
import {seatFootOnTable} from '../src/core/mesh-table-support';
import {detectorHousing,roomTabletop} from '../src/core/room-geometry';
import {projectElbow,type ElbowSettings} from '../src/core/mesh-elbow';

const root='public/anatomy/regional/foot';
const registration=JSON.parse(readFileSync(root+'.json','utf8')) as RegionalRegistration;
assert.equal(registration.region,'Foot');
const mesh=withRegionalEnvelope({...decodeRegionalMesh(Uint8Array.from(readFileSync(root+'.bin')).buffer),registration});
const geometry={beam:'vertical' as const,detectorWidthMm:240,detectorHeightMm:300};
const housing=detectorHousing(geometry),table=roomTabletop(geometry,false);
const raw=(projection:string,rotation:number,x=0,y=0)=>poseRegionalMesh(mesh,'Foot',projection,rotation,x,y);
function gaps(pose:ReturnType<typeof raw>){
 return [housing,table].map(box=>(nearestSkinInFootprint(pose.positions,box)?.[2]??Infinity)-box.centre[2]-box.size[2]/2);
}
for(const projection of ['DP','Oblique']){
 const p=raw(projection,0);
 assert.equal(seatFootOnTable(p,geometry).pose,p,'Working preset must retain original attenuation buffer');
}
let checks=0;
for(const projection of ['DP','Oblique','Lateral'])for(const rotation of [-45,-25,0,10,25,45])
for(const x of [-100,0,100])for(const y of [-100,0,100]){
 const base=raw(projection,rotation,x,y),{pose,correctionMm}=seatFootOnTable(base,geometry);
 const nearest=Math.min(...gaps(base));
 if(!Number.isFinite(nearest))assert.equal(pose,base);
 else{
  assert.ok(Math.abs(correctionMm-(8-nearest))<.001);
  assert.ok(Math.abs(Math.min(...gaps(pose))-8)<.001);
  assert.equal(pose.layers,base.layers);
  for(let i=0;i<pose.positions.length;i+=3){
   assert.equal(pose.positions[i],base.positions[i]);
   assert.equal(pose.positions[i+1],base.positions[i+1]);
   assert.ok(Math.abs(pose.positions[i+2]-base.positions[i+2]-correctionMm)<.001);
  }
 }
 checks++;
}
const shifted=raw('Lateral',25,2000);
assert.equal(seatFootOnTable(shifted,geometry).pose,shifted);
assert.equal(seatFootOnTable(shifted,{...geometry,beam:'horizontal'}).pose,shifted);
const base=raw('Lateral',25),candidate=seatFootOnTable(base,geometry);
assert.ok(gaps(base)[0]>130 && gaps(base)[1]>85);
assert.ok(Math.abs(candidate.correctionMm+80.399)<.05);
assert.ok(gaps(candidate.pose)[0]>45 && Math.abs(gaps(candidate.pose)[1]-8)<.001,
 'Table support must not unrealistically snap the malpositioned anatomy onto the detector');
const settings:ElbowSettings={view:'AP',flexion:0,rotation:25,patientX:0,patientY:0,kVp:57,mAs:2,sidCm:110,
 field:{x:10,y:20,width:220,height:260},detector:{grid:false,seed:2,quantumNoise:false}};
const dummy={triangles:[],medial:[0,0,0] as [number,number,number],lateral:[1,0,0] as [number,number,number]};
const receptor={width:240,height:300},a=projectElbow(dummy,settings,base,receptor),b=projectElbow(dummy,settings,candidate.pose,receptor);
assert.deepEqual(a.fieldMask,b.fieldMask);
const changed=b.lineIntegral.reduce((n,v,i)=>n+Number(Math.abs(v-a.lineIntegral[i])>.01),0);
assert.ok(changed>1000);
console.log({checks,baseline:gaps(base),candidate:gaps(candidate.pose),delta:candidate.correctionMm,changed});
