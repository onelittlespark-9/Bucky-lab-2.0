import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {abdomenRayPose,densityMesh,projectAbdomenDensity,type AbdomenDensity} from '../src/core/abdomen-density';
import {parseAbdomenLandmarks,projectAbdomenLandmarks} from '../src/core/abdomen-field-guide';
import {intersection,teachingTarget} from '../src/core/manual-exposure';
import {poseRegionalMesh} from '../src/core/regional-mesh';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';
import type {ElbowSettings} from '../src/core/mesh-elbow';

const path='public/anatomy/registered-abdomen/';
const [source,bytes,review]=await Promise.all([
 readFile(path+'source.json','utf8').then(JSON.parse),
 readFile(path+'density.bin'),
 readFile('public/cases/totalseg-s1397/regions.json','utf8').then(JSON.parse),
]);
assert.equal(createHash('sha256').update(bytes).digest('hex'),source.sha256);
const landmarks=parseAbdomenLandmarks(source.landmarks,source.dimensions,source.sourceBounds.z0)!;
assert.equal(landmarks.length,3);
assert.equal(parseAbdomenLandmarks({},source.dimensions,0),undefined);
assert.equal(parseAbdomenLandmarks(source.landmarks,source.dimensions,99),undefined);
for(const l of landmarks)assert.deepEqual(l.bounds,review.regions[l.id].bounds,'Use the actual source segmentation extents');
for(const name of ['hip_left','hip_right'])assert.equal(source.landmarks[name].z0,source.sourceBounds.z0,'Inferior source-boundary caveat must reflect the actual hips');

const d:AbdomenDensity={region:'Abdomen',hu:new Int16Array(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)),dimensions:source.dimensions,spacingMm:source.spacingMm,centre:source.centre,abdomenLandmarks:landmarks};
const mesh=densityMesh(d),position=RADIOGRAPHIC_POSITIONS.find(p=>p.id==='abdomen-ap-supine')!;
const w=350,h=430;
const full={x:0,y:0,width:w,height:h},old={x:35,y:43,width:280,height:344};
const cfg:ElbowSettings={view:'AP',rotation:0,flexion:0,patientX:0,patientY:0,kVp:73,mAs:25,sidCm:110,field:full};
const nominal=poseRegionalMesh(mesh,'Abdomen','AP supine',0,0,0);
const guide=teachingTarget(position,nominal,w,h,cfg);
assert.equal(guide.abdomenLandmarks?.length,3);
const bladder=guide.abdomenLandmarks!.find(l=>l.id==='urinary_bladder')!.field;
const bladderFraction=intersection(old,bladder)/(bladder.width*bladder.height);
console.log('Named bounds (detector mm)',guide.abdomenLandmarks,'old bladder fraction',bladderFraction,'new bounds',guide.field);
assert.ok(bladderFraction<.95,'The old percentage guide must demonstrably clip bladder bounds');
assert.ok(intersection(full,bladder)>=.999*bladder.width*bladder.height);
assert.ok(guide.abdomenLandmarks!.filter(l=>l.id.startsWith('kidney')).every(({field:f})=>intersection(old,f)>=.999999*f.width*f.height));
// The exact inverse ray must pass through every independently enumerated
// source-box corner under both nominal and displaced, angled positioning.
for(const [translation,yaw,sid,angle] of [[[0,0],0,1100,0],[[27,-65],20,950,11]] as const){
 const pose=poseRegionalMesh(mesh,'Abdomen','AP supine',yaw,translation[0],translation[1]).abdomenPose!;
 const zones=projectAbdomenLandmarks(pose,w,h,sid,angle)!;
 for(let i=0;i<landmarks.length;i++){
  const b=landmarks[i].bounds,zone=zones[i].field;
  const [cx,cy,cz]=d.centre,[sx,sy,sz]=d.spacingMm;
  let lx=Infinity,ly=Infinity,hx=-Infinity,hy=-Infinity;
  for(const vx of [b.x0-.5,b.x1+.5])for(const vy of [b.y0-.5,b.y1+.5])for(const vz of [b.z0-.5,b.z1+.5]){
   const p=[vx,vy,vz],u=-(vx-cx)*sx,z=(vy-cy)*sy,worldZ=pose.z+u*pose.sin+z*pose.cos;
   const f=(sid-worldZ)/sid,detectorX=(pose.x+u*pose.cos-z*pose.sin)/f;
   const tan=Math.tan(angle*Math.PI/180),detectorY=(pose.y+(vz-cz)*sz+tan*worldZ)/f;
   const ray=abdomenRayPose(pose,detectorX,detectorY,sid,tan);
   for(let k=0;k<3;k++)assert.ok(Math.abs(ray.a[k]+(ray.b[k]-ray.a[k])*worldZ/sid-p[k])<1e-7);
   lx=Math.min(lx,w/2+detectorX);hx=Math.max(hx,w/2+detectorX);
   ly=Math.min(ly,h/2-detectorY);hy=Math.max(hy,h/2-detectorY);
  }
  [lx,ly,hx-lx,hy-ly].forEach((v,k)=>assert.ok(Math.abs(v-[zone.x,zone.y,zone.width,zone.height][k])<1e-7));
 }
}
const small=projectAbdomenDensity(nominal.abdomenPose!,{...cfg,field:old},w,h);
const expanded=projectAbdomenDensity(nominal.abdomenPose!,{...cfg,field:{...old,height:h-old.y}},w,h);
let restored=0;
for(let i=0;i<small.fieldMask.length;i++){
 if(small.fieldMask[i])assert.equal(small.lineIntegral[i],expanded.lineIntegral[i]);
 const x=i%w,y=Math.floor(i/w);
 if(x>=bladder.x&&x<bladder.x+bladder.width&&y>=bladder.y&&y<bladder.y+bladder.height&&!small.fieldMask[i]&&expanded.lineIntegral[i]>.05)restored++;
}
assert.ok(restored>500,'Opening the appropriate part of the field restores actual attenuating rays in the predicted region');
console.log('Restored attenuating rays in the bladder-bound region:',restored);
