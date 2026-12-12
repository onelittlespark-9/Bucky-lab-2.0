import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decodeRegionalMesh,poseRegionalMesh,withRegionalEnvelope,type RegionalRegistration} from '../src/core/regional-mesh';
import {nearestSkinInFootprint} from '../src/core/lateral-detector-contact';
import {MESH_TABLE_MARGIN_MM,supportMeshOnTable} from '../src/core/mesh-table-support';
import {detectorHousing,roomTabletop} from '../src/core/room-geometry';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';
import {regionalDetectorCm} from '../src/core/detector-workspace';
import {receptorPoint} from '../src/core/room-surface-projection';
import {projectElbow,type ElbowSettings} from '../src/core/mesh-elbow';

const root='public/anatomy/regional/humerus';
const registration=JSON.parse(readFileSync(root+'.json','utf8')) as RegionalRegistration;
assert.equal(registration.region,'Humerus');
const mesh=withRegionalEnvelope({...decodeRegionalMesh(Uint8Array.from(readFileSync(root+'.bin')).buffer),registration});
const humerus=registration.bones.indexOf('ta2-1180.l');
assert.ok(humerus>=0);
const detector={width:350,height:430};
const dummy={triangles:[],medial:[0,0,0] as [number,number,number],lateral:[1,0,0] as [number,number,number]};
let cases=0;
for(const p of RADIOGRAPHIC_POSITIONS.filter(v=>v.region==='Humerus')){
 const [w,h]=regionalDetectorCm(p).map(v=>v*10),sidMm=p.exposure.sidCm*10;
 assert.deepEqual([w,h],[detector.width,detector.height]);
 const g={beam:p.beam,detectorWidthMm:w,detectorHeightMm:h,sourceDistanceMm:sidMm,tubeAngleDeg:p.tubeAngleDeg,sidMm,field:{x:0,y:0,width:100,height:100}};
 const supports=[detectorHousing(g),roomTabletop(g,false)];
 const gaps=(pose:ReturnType<typeof poseRegionalMesh>)=>supports.map(box=>(nearestSkinInFootprint(pose.positions,box)?.[2]??Infinity)-(box.centre[2]+box.size[2]/2));
 const raw=(r:number,x:number,y:number)=>poseRegionalMesh(mesh,'Humerus',p.projection,r,x,y);
 let touched=0;
 for(const r of [-45,-30,-15,0,15,30,45])for(const x of [-100,0,100])for(const y of [-100,0,100]){
  const input=raw(r,x,y),before=Math.min(...gaps(input)),out=supportMeshOnTable(input,g);
  const correction=Math.max(0,MESH_TABLE_MARGIN_MM-before);
  assert.ok(Math.abs(out.correctionMm-correction)<1e-5);
  assert.ok(Math.min(...gaps(out.pose))>=MESH_TABLE_MARGIN_MM-.001);
  if(!correction)assert.equal(out.pose,input);
  else {
   assert.equal(out.pose.layers,input.layers);
   assert.equal(out.pose.colours,input.colours);
   for(let i=0;i<input.positions.length;i+=3){
    assert.equal(out.pose.positions[i],input.positions[i]);
    assert.equal(out.pose.positions[i+1],input.positions[i+1]);
    assert.ok(Math.abs(out.pose.positions[i+2]-input.positions[i+2]-correction)<.001);
   }
   touched++;
  }
  cases++;
 }
 assert.ok(touched>0,p.id+' must include reachable collisions');
 const neutral=raw(0,0,0),solved=supportMeshOnTable(neutral,g).pose;
 if(p.projection==='AP')assert.equal(solved,neutral);
 // The entire native long bone (not just the centre point) still fits on
 // the full neutral receptor after enforcing physical equipment support.
 for(let t=0;t<solved.layers.length;t++)if(solved.layers[t]===humerus)for(let i=9*t;i<9*t+9;i+=3){
  const [px,py]=receptorPoint([solved.positions[i],solved.positions[i+1],solved.positions[i+2]],g);
  assert.ok(Math.abs(px)<w/2&&Math.abs(py)<h/2);
 }
 const [rotation,patientX,patientY]=p.projection==='AP'?[45,0,-100]:[0,0,0];
 const input=raw(rotation,patientX,patientY),{pose,correctionMm}=supportMeshOnTable(input,g);
 assert.ok(gaps(input)[0] < (p.projection==='AP'?-50:-95));
 assert.ok(Math.abs(gaps(pose)[0]-MESH_TABLE_MARGIN_MM)<.001);
 const settings:ElbowSettings={view:'AP',rotation,flexion:0,patientX,patientY,kVp:p.exposure.kVp,mAs:p.exposure.mAs,sidCm:p.exposure.sidCm,
  field:{x:0,y:0,width:w,height:h},detector:{grid:false,seed:2,quantumNoise:false}};
 const a=projectElbow(dummy,settings,input,detector), b=projectElbow(dummy,settings,pose,detector);
 assert.deepEqual(a.fieldMask,b.fieldMask);
 const changed=b.lineIntegral.filter((v,i)=>Math.abs(v-a.lineIntegral[i])>.02).length;
 assert.ok(changed>5000);
 console.log(p.id,{before:gaps(input),after:gaps(pose),correctionMm,changed,touched});
 assert.equal(supportMeshOnTable(raw(25,2000,0),g).correctionMm,0);
}
assert.equal(cases,126);
