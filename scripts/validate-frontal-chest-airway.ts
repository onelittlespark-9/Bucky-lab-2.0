import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {BoxGeometry} from 'three';
import {airwayMaterialPaths} from '../src/core/projection-material-path';
import {chestRay,chestSpectrum} from '../src/core/chest-physics';
import {projectElbow,type ElbowModel,type ElbowSettings,type PosedElbow} from '../src/core/mesh-elbow';
import {loadRegisteredChestCandidate,poseRegionalMesh} from '../src/core/regional-mesh';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';

const model:ElbowModel={triangles:[],medial:[0,0,0],lateral:[1,0,0]};
// The overlapping airway pieces are a union; heart replaces lung, and
// material outside the registered body chord does not attenuate as airway.
assert.deepEqual(airwayMaterialPaths([[5,14],[12,23]],[[10,20]],[[14,18]],7,22),{total:15,inLung:6});
const boxes=[{z:108,d:200},{z:158,d:80}];
const box=(z:number,d:number)=>new BoxGeometry(18,18,d).toNonIndexed().translate(0,0,z).getAttribute('position').array;
function sample(depthAware:boolean,airwayZ:number){
 const points=boxes.map(({z,d})=>box(z,d)).concat(box(airwayZ,12));
 const pose:PosedElbow={positions:Float32Array.from(points.flatMap(p=>Array.from(p))),colours:new Float32Array(0),
  layers:Uint16Array.from(points.flatMap((p,i)=>Array(p.length/9).fill(i))),boneCount:0,
  chestLayerNames:['skin','lung_l','trachea'],chordLayers:[true,true,false],lungChordLayers:[1],chestAirwayDepth:depthAware};
 const settings:ElbowSettings={view:'AP',rotation:0,flexion:0,patientX:0,patientY:0,kVp:125,mAs:2,field:{x:0,y:0,width:20,height:20}};
 return projectElbow(model,settings,pose,{width:20,height:20}).lineIntegral[10*20+8];
}
const inLung=sample(true,158),inFront=sample(true,24);
assert.equal(sample(false,158),sample(false,24),'Baseline reproduces the identical attenuation error at two different depths');
assert.equal(sample(false,158),inLung,'An entirely intrapulmonary airway retains the original budget');
const analytical=chestRay({envelope:200,lung:80,bone:0,vessel:0,airway:12,airwayInLung:0},chestSpectrum(125));
assert.ok(Math.abs(inFront-analytical)<1e-6&&inLung-inFront>.15);

// Vessel priority may consume the whole lung segment. The excess registered
// lung airway cannot then leak into and displace unrelated soft tissue.
const crowded={envelope:200,lung:12,bone:0,vessel:12,airway:10,airwayInLung:10};
assert.equal(chestRay(crowded,chestSpectrum(125)),chestRay({...crowded,airway:0,airwayInLung:0},chestSpectrum(125)));
const dir='public/anatomy/radregistry-chest';
const mesh=await loadRegisteredChestCandidate(new File([Uint8Array.from(gunzipSync(readFileSync(dir+'/chest.meshpack.bin')))],'chest.bin'),
 new File([readFileSync(dir+'/chest.json','utf8')],'chest.json'));
assert.equal(poseRegionalMesh(mesh,'Chest','Lateral erect',0,0,0).chestAirwayDepth,false);
assert.equal(poseRegionalMesh({...mesh,registration:{...mesh.registration!,sourceKind:'registered-ct-candidate'}},
 'Chest','PA erect',0,0,0).chestAirwayDepth,false);
const width=350,height=430;
for(const id of ['chest-pa-erect','chest-ap']){
 const {projection,exposure}=RADIOGRAPHIC_POSITIONS.find(p=>p.id===id)!;
 for(const shifted of [false,true]){
  const [rotation,x,y]=shifted?[12,-20,25]:[0,0,0];
  const pose=poseRegionalMesh(mesh,'Chest',projection,rotation,x,y);
  assert.ok(pose.chestAirwayDepth);
  const compare=(p:PosedElbow)=>projectElbow(model,{view:'AP',rotation,patientX:x,patientY:y,flexion:0,kVp:exposure.kVp,mAs:exposure.mAs,
   sidCm:exposure.sidCm,field:shifted?{x:35,y:60,width:280,height:320}:{x:0,y:0,width,height},
   detector:{grid:!!exposure.grid,seed:1,scatterStrength:.08,scatterModel:'transmitted-single-scatter',quantumNoise:false}},p,{width,height});
  const prior=compare({...pose,chestAirwayDepth:false}),next=compare(pose);
  assert.deepEqual(prior.fieldMask,next.fieldMask);
  assert.deepEqual(prior.surface,next.surface);
  let changed=0,moreTransmitted=0,peak=0,peakGray=0;
  for(let i=0;i<next.lineIntegral.length;i++){
   const delta=prior.lineIntegral[i]-next.lineIntegral[i];
   if(Math.abs(delta)>.01){changed++;moreTransmitted+=Number(delta>0);}
   if(!next.fieldMask[i])assert.equal(next.radiograph[i*4],8);
   peak=Math.max(peak,delta);
   peakGray=Math.max(peakGray,prior.radiograph[i*4]-next.radiograph[i*4]);
  }
  assert.ok(changed>250&&changed<10000);
  assert.ok(moreTransmitted>.70*changed&&peak>.14&&peakGray>=4);
  console.log(id,shifted?'oblique/cropped':'neutral',{changed,moreTransmitted,peak,peakGray});
 }
}
