import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {regionalDetectorCm} from '../src/core/detector-workspace';
import {nearestSkinInFootprint} from '../src/core/lateral-detector-contact';
import {projectElbow,type ElbowModel,type ElbowSettings} from '../src/core/mesh-elbow';
import {MESH_TABLE_MARGIN_MM,supportMeshOnTable} from '../src/core/mesh-table-support';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';
import {atlasTorsoDisplay,decodeRegionalMesh,poseRegionalMesh,withRegionalEnvelope,type RegionalRegistration} from '../src/core/regional-mesh';
import {detectorHousing,roomTabletop} from '../src/core/room-geometry';

const root='public/anatomy/regional/ankle';
const registration=JSON.parse(readFileSync(root+'.json','utf8')) as RegionalRegistration;
const mesh=withRegionalEnvelope({...decodeRegionalMesh(Uint8Array.from(readFileSync(root+'.bin')).buffer),registration});
const hinge=mesh.registration?.hinge;
assert.ok(hinge);
const skinFrom=mesh.layers.indexOf(mesh.structures-1)*9;
const empty:ElbowModel={triangles:[],medial:[0,0,0],lateral:[1,0,0]};
let checked=0;
for(const p of RADIOGRAPHIC_POSITIONS.filter(p=>p.region==='Ankle')){
 const [width,height]=regionalDetectorCm(p).map(cm=>cm*10),geometry={detectorWidthMm:width,detectorHeightMm:height,beam:p.beam};
 const equipment=[detectorHousing(geometry),roomTabletop(geometry,false)];
 const gaps=(pose:ReturnType<typeof poseRegionalMesh>)=>equipment.map(box=>(nearestSkinInFootprint(pose.positions,box)?.[2]??Infinity)-box.centre[2]-box.size[2]/2);
 const raw=(rotation=0,flexion=0,x=0,y=0)=>poseRegionalMesh(mesh,'Ankle',p.projection,rotation,x,y,flexion,
  hinge.distalLayers,hinge.pivot,hinge.axis,hinge.distalDirection);
 const neutral=raw();
 assert.equal(supportMeshOnTable(neutral,geometry).pose,neutral);
 let corrections=0;
 for(const rotation of [-45,-30,0,30,45])for(const flexion of [-35,-15,0,25,60])
 for(const x of [-100,0,100])for(const y of [-100,-75,0,100]){
  const input=raw(rotation,flexion,x,y);
  const {pose,correctionMm}=supportMeshOnTable(input,geometry);
  const expected=Math.max(0,MESH_TABLE_MARGIN_MM-Math.min(...gaps(input)));
  assert.ok(Math.abs(correctionMm-expected)<1e-5);
  assert.ok(Math.min(...gaps(pose))>=MESH_TABLE_MARGIN_MM-.001);
  if(!correctionMm)assert.equal(pose,input);
  else{
   corrections++;
   assert.equal(input.layers,pose.layers);
   for(let i=0;i<input.positions.length;i+=3){
    assert.equal(pose.positions[i],input.positions[i]);
    assert.equal(pose.positions[i+1],input.positions[i+1]);
    assert.ok(Math.abs(pose.positions[i+2]-input.positions[i+2]-correctionMm)<.001);
   }
  }
  checked++;
 }
 const lateral=p.id==='ankle-lateral',rotation=lateral?-30:-45,flexion=-35,x=lateral?-100:0,y=-100;
 const input=raw(rotation,flexion,x,y),{pose,correctionMm}=supportMeshOnTable(input,geometry);
 // The smoother lateral surface clears the housing here without translation.
 if(lateral){
  assert.ok(gaps(input)[0]>1);
  assert.equal(pose,input);
 }else{
  assert.ok(gaps(input)[0]<-.2&&Math.abs(gaps(pose)[0]-MESH_TABLE_MARGIN_MM)<.001);
  assert.ok(corrections>0);
 }
 assert.deepEqual(atlasTorsoDisplay(pose,mesh.registration!,true,1).skin.positions,pose.positions.subarray(skinFrom));
 const {kVp,mAs,sidCm,grid}=p.exposure;
 const settings:ElbowSettings={view:'AP',rotation,flexion,patientX:x,patientY:y,kVp,mAs,sidCm,tubeAngleDeg:p.tubeAngleDeg,
  field:{x:6,y:8,width:width-12,height:height-16},detector:{grid:!!grid,seed:7,quantumNoise:false}};
 const [before,after]=[input,pose].map(q=>projectElbow(empty,settings,q,{width,height}));
 assert.deepEqual(before.fieldMask,after.fieldMask);
 const changed=after.lineIntegral.reduce((n,v,i)=>n+Number(Math.abs(v-before.lineIntegral[i])>.005),0);
 if(lateral)assert.equal(changed,0);
 else assert.ok(changed>150);
 console.log(p.id,{before:gaps(input),after:gaps(pose),correctionMm,changed,corrections});
}
console.log('Checked '+checked+' ankle/table poses');
