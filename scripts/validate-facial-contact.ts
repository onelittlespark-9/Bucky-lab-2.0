import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {atlasTorsoDisplay,decodeRegionalMesh,poseRegionalMesh,withRegionalEnvelope,type RegionalRegistration} from '../src/core/regional-mesh';
import {FACIAL_RECEPTOR_CLEARANCE_MM} from '../src/core/facial-contact';
import {projectElbow,type ElbowSettings,type ElbowModel} from '../src/core/mesh-elbow';
import {teachingTarget} from '../src/core/manual-exposure';
import {regionalScatterModel} from '../src/core/detector-physics';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';
import {regionalDetectorCm} from '../src/core/detector-workspace';

const root='public/anatomy/regional/facial-bones';
const raw=readFileSync(root+'.bin'),registration=JSON.parse(readFileSync(root+'.json','utf8')) as RegionalRegistration;
const mesh=withRegionalEnvelope({...decodeRegionalMesh(Uint8Array.from(raw).buffer),registration});
const dummy:ElbowModel={triangles:[],medial:[0,0,0],lateral:[1,0,0]};
const start=mesh.layers.indexOf(mesh.structures-1)*9;
for(const p of RADIOGRAPHIC_POSITIONS.filter(p=>p.region==='Facial bones')){
 const [w,h]=regionalDetectorCm(p).map(v=>v*10),dims={widthMm:w,heightMm:h};
 const make=(pitch:number,clearanceMm?:number,roll=0,x=0,y=0)=>poseRegionalMesh(mesh,'Facial bones',p.projection,roll,x,y,0,[],undefined,undefined,undefined,pitch,{...dims,clearanceMm});
 const baseline=make(45),closer=make(45,0),farther=make(45,30);
 assert.ok(baseline.facialContact&&closer.facialContact&&farther.facialContact);
 const min=(pose:typeof baseline)=>{let z=Infinity;for(let j=2;j<pose.positions.length;j+=3)z=Math.min(z,pose.positions[j]);return z;};
 const {noseMm,chinMm}=closer.facialContact;
 assert.ok(Math.abs(min(baseline)-8)<.01);
 assert.ok(Math.abs(min(closer)-FACIAL_RECEPTOR_CLEARANCE_MM)<.001);
 assert.ok(Math.abs(min(farther)-30)<.001);
 assert.ok(noseMm!==null&&noseMm>43&&noseMm<46);
 assert.ok(chinMm!==null&&Math.abs(chinMm-FACIAL_RECEPTOR_CLEARANCE_MM)<.001);
 assert.ok(Math.abs(baseline.facialContact.noseMm!-noseMm-7.75)<.01);
 assert.ok(Math.abs(farther.facialContact.noseMm!-noseMm-29.75)<.01);
 for(const pose of [closer,farther]){
  const shift=pose.positions[2]-baseline.positions[2];
  for(let i=0;i<pose.positions.length;i++)assert.ok(Math.abs(pose.positions[i]-baseline.positions[i]-(i%3===2?shift:0))<.00008);
  assert.deepEqual(atlasTorsoDisplay(pose,mesh.registration!,true,1).skin.positions,pose.positions.subarray(start));
 }
 // Stress the support plane at edge positions, including where a close
 // surface point lies outside the physical detector rectangle.
 for(const [pitch,yaw] of [[-20,0],[0,-20],[8,0],[25,20],[45,-45],[65,45]]){
  const pose=make(pitch,0,yaw,0,0);
  assert.ok(min(pose)>=.249);
  assert.ok(pose.facialContact);
 }
 const off=make(45,0,0,130,0);
 assert.equal(off.facialContact?.noseMm,null);
 assert.equal(off.facialContact?.chinMm,null);
 const settings:ElbowSettings={view:'AP',flexion:0,rotation:0,patientX:0,patientY:0,kVp:p.exposure.kVp,mAs:p.exposure.mAs,sidCm:p.exposure.sidCm,tubeAngleDeg:p.tubeAngleDeg,field:{x:12,y:15,width:w-24,height:h-30},detector:{grid:!!p.exposure.grid,seed:1,scatterStrength:.08,scatterModel:regionalScatterModel(p.region)}};
 const xray=[baseline,closer,farther].map(pose=>projectElbow(dummy,settings,pose,{width:w,height:h}));
 assert.deepEqual(xray[0].fieldMask,xray[1].fieldMask);
 assert.deepEqual(xray[0].fieldMask,xray[2].fieldMask);
 for(const other of xray.slice(1))assert.ok(xray[0].lineIntegral.filter((v,i)=>Math.abs(v-other.lineIntegral[i])>.01).length>500);
 assert.notDeepEqual(teachingTarget(p,baseline,w,h,settings).centering,teachingTarget(p,closer,w,h,settings).centering);
 console.log(p.id,{defaultGap:baseline.facialContact,closestGap:closer.facialContact,withdrawnGap:farther.facialContact});
}
