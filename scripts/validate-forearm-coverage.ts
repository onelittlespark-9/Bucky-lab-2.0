import assert from 'node:assert/strict';
import {FOREARM_OFF_RECEPTOR_MM} from '../src/core/learning-evidence';
import {readFile} from 'node:fs/promises';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';
import {regionalDetectorCm} from '../src/core/detector-workspace';
import {forearmEndCoverage,forearmTarget,intersection,teachingTarget,type Field} from '../src/core/manual-exposure';
import {decodeRegionalMesh,withRegionalEnvelope,poseRegionalMesh,type RegionalRegistration} from '../src/core/regional-mesh';
import {buildSoftTissueEnvelope} from '../src/core/soft-tissue-envelope';
import {surfaceTopology} from './pelvis-shared-candidate';
import {examiner,ripple,minReceptorZ,outlineArea} from './limb-surface-checks';
import {projectElbow,type ElbowSettings,type ElbowModel} from '../src/core/mesh-elbow';

const buf=await readFile('public/anatomy/regional/forearm.bin');
const registration=JSON.parse(await readFile('public/anatomy/regional/forearm.json','utf8')) as RegionalRegistration;
const raw={...decodeRegionalMesh(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength) as ArrayBuffer),registration};
const mesh=withRegionalEnvelope(raw),skin=mesh.positions.subarray(raw.positions.length);
assert.deepEqual(mesh.positions.subarray(0,raw.positions.length),raw.positions);
assert.deepEqual(mesh.layers.subarray(0,raw.layers.length),raw.layers);
const oldSkin=buildSoftTissueEnvelope(raw.positions,raw.layers,6);
const beforePositions=new Float32Array(raw.positions.length+oldSkin.length),beforeLayers=new Uint16Array(raw.layers.length+oldSkin.length/9);
beforePositions.set(raw.positions);beforePositions.set(oldSkin,raw.positions.length);
beforeLayers.set(raw.layers);beforeLayers.fill(raw.structures,raw.layers.length);
const before={...mesh,positions:beforePositions,layers:beforeLayers};
const topology=surfaceTopology(skin);
assert.equal(topology.components,1);
assert.ok(topology.triangles<45000);
console.log('Closed forearm topology',topology);
const dummy:ElbowModel={triangles:[],medial:[0,0,0],lateral:[1,0,0]};
for(const p of RADIOGRAPHIC_POSITIONS.filter(p=>p.region==='Forearm')){
 const [w,h]=regionalDetectorCm(p).map(v=>10*v);
 assert.deepEqual([w,h],[300,400]);
 const full={x:0,y:0,width:w,height:h};
 const old={x:(w-240)/2,y:(h-300)/2,width:240,height:300};
 const cfg:ElbowSettings={view:'AP',rotation:0,flexion:0,patientX:0,patientY:0,kVp:p.exposure.kVp,mAs:p.exposure.mAs,sidCm:p.exposure.sidCm,tubeAngleDeg:p.tubeAngleDeg,field:full};
 for(const rotation of [0,15,-15]){
  const settings={...cfg,rotation};
  const pair=[before,mesh].map(m=>poseRegionalMesh(m,'Forearm',p.projection,rotation,0,0));
  const shells=pair.map(q=>q.positions.subarray(raw.positions.length));
  const roughness=shells.map(ripple), areaRatio=outlineArea(shells[1])/outlineArea(shells[0]);
  assert.ok(areaRatio>.88&&areaRatio<1.06,'Keep the projected shaft envelope close to the original size');
  assert.ok(roughness[1]<.15*roughness[0],'Remove grid steps through the shaft');
  const support=shells.map(shell=>minReceptorZ(shell,w,h)),dz=pair[1].positions[2]-pair[0].positions[2];
  assert.ok(support[1]>=7&&Math.abs(dz)<3,'Keep support near the original pose and in front of the detector');
  const inside=examiner(shells[1]);let count=0;
  for(let t=0;t<raw.layers.length;t++)for(let i=t*9;i<t*9+9;i+=3){
   for(let k=0;k<3;k++)assert.ok(Math.abs(pair[1].positions[i+k]-pair[0].positions[i+k]-(k===2?dz:0))<.00012,'Preserve all internal relative positions');
   if(raw.layers[t]<raw.boneCount){
    assert.ok(inside(pair[1].positions[i],pair[1].positions[i+1]+.0001871,pair[1].positions[i+2]+.0002789),'Keep all source bones inside the skin');
    count++;
   }
  }
  const coverage=pair.map(q=>forearmTarget(p,q,w,h,settings));
  for(const f of coverage){
   assert.ok(f);
   assert.equal(intersection(full,f),f.width*f.height,'Elbow and wrist targets must fit at each tested rotation');
  }
  assert.ok(coverage[0]&&coverage[1]);
  for(const k of ['x','y','width','height'] as const)assert.ok(Math.abs(coverage[1][k]-coverage[0][k])<1.0,'Near-identical projected joint coverage');
  const [a,b]=pair.map(q=>projectElbow(dummy,settings,q,{width:w,height:h}));
  assert.deepEqual(a.fieldMask,b.fieldMask);
  assert.ok(b.lineIntegral.some((n,i)=>Math.abs(n-a.lineIntegral[i])>.15),'Interpolation must carry through to actual attenuation');
  console.log(p.id,{rotation,roughness,areaRatio,support,dz,count});
 }
 const neutral=poseRegionalMesh(mesh,'Forearm',p.projection,0,0,0);
 const guide=teachingTarget(p,neutral,w,h,cfg),ends=guide.forearmEnds;
 assert.ok(ends);
 const {elbow,wrist}=ends;
 assert.ok(elbow.y+elbow.height<wrist.y,'The two native joint-end bands must be separate');
 for(const [endName,box] of Object.entries(ends)){
  assert.equal(forearmEndCoverage(box,full,w,h),'fits');
  const isElbow=endName==='elbow',cutY=isElbow?box.y+5:box.y+box.height-5;
  const cut=isElbow?{...full,y:cutY,height:h-cutY}:{...full,height:cutY};
  const other=isElbow?wrist:elbow;
  assert.ok(intersection(cut,guide.field)/(guide.field.width*guide.field.height)>.95,'High combined overlap can still clip one end');
  assert.equal(forearmEndCoverage(box,cut,w,h),'clipped');
  assert.equal(forearmEndCoverage(other,cut,w,h),'fits');
  const image=projectElbow(dummy,{...cfg,field:cut},neutral,{width:w,height:h});
  const fullImage=projectElbow(dummy,cfg,neutral,{width:w,height:h});
  assert.ok(fullImage.lineIntegral.some((v,i)=>{
   const x=i%w+.5,y=Math.floor(i/w)+.5;
   return v>.2&&!image.fieldMask[i]&&x>=box.x&&x<box.x+box.width&&y>=box.y&&y<box.y+box.height;
  }),'A high-overlap cut must lose real attenuating rays at the named end');
  assert.equal(forearmEndCoverage(box,{...full,y:other.y,height:other.height},w,h),'outside-field');
  const moved=poseRegionalMesh(mesh,'Forearm',p.projection,0,0,isElbow?100:-100);
  const translated=teachingTarget(p,moved,w,h,cfg).forearmEnds!;
  assert.equal(forearmEndCoverage(translated[isElbow?'elbow':'wrist'],full,w,h),'off-receptor');
  console.log(p.id,endName,{box,cut,overlap:intersection(cut,guide.field)/(guide.field.width*guide.field.height)});
 }
 const target=forearmTarget(p,neutral,w,h,cfg);
 assert.ok(target,'Forearm joint labels loaded');
 assert.equal(intersection(full,target),target.width*target.height,'Both joints, the complete shafts and their teaching margin must fit at the default position');
 assert.ok(intersection(old,target)<target.width*target.height,'The old receptor cropped the target anatomy');
 assert.equal(target.y<old.y,true,'The previous field cuts distal humerus at the top');
 assert.equal(target.y+target.height>old.y+old.height,true,'The previous field cuts proximal carpals at the bottom');
 const exposed=projectElbow(dummy,cfg,neutral,{width:w,height:h});
 const clipped=projectElbow(dummy,{...cfg,field:old},neutral,{width:w,height:h});
 function attainedInBand(field:Field){
  let valid=0,excluded=0;
  for(let y=Math.ceil(field.y);y<Math.floor(field.y+field.height);y++)for(let x=Math.ceil(field.x);x<Math.floor(field.x+field.width);x++){
   const i=y*w+x;
   if(exposed.lineIntegral[i]>.2){valid++;if(!clipped.fieldMask[i])excluded++;}
  }
  return {valid,excluded};
 }
 const nearElbow=attainedInBand({...target,height:old.y-target.y});
 const nearWrist=attainedInBand({...target,y:old.y+old.height,height:target.y+target.height-old.y-old.height});
 assert.ok(nearElbow.valid>25&&nearElbow.excluded===nearElbow.valid,'X-ray must expose anatomy above the old receptor');
 assert.ok(nearWrist.valid>25&&nearWrist.excluded===nearWrist.valid,'X-ray must expose anatomy below the old receptor');
 const moved=poseRegionalMesh(mesh,'Forearm',p.projection,0,15,25);
 const movedTarget=teachingTarget(p,moved,w,h,{...cfg,patientX:15,patientY:25}).field;
 assert.ok(movedTarget.x>target.x+12&&movedTarget.y<target.y-20,'The aid must follow the actual positioned bones');
 if(p.id==='forearm-ap'){
  const y=FOREARM_OFF_RECEPTOR_MM;
  const displaced=poseRegionalMesh(mesh,'Forearm',p.projection,0,0,y);
  const manual={...cfg,patientY:y};
  const box=forearmTarget(p,displaced,w,h,manual);
  assert.ok(box&&box.y<-16&&box.y+box.height<h,'The elbow end exceeds the receptor, not the wrist');
  const before=projectElbow(dummy,manual,displaced,{width:w,height:h});
  assert.deepEqual(before.fieldMask,exposed.fieldMask);
  assert.ok(before.fieldMask.every(v=>v===1),'No jaw closed in either lesson exposure');
  const top=(v:Float32Array)=>v.slice(0,w*18).reduce((n,a)=>n+Number(a>.2),0);
  assert.ok(top(before.lineIntegral)>200&&top(before.lineIntegral)>1.5*top(exposed.lineIntegral),'The cut at the receptor edge must come from positioning');
  console.log('Forearm knowledge check',{offReceptorY:box.y,topBandBefore:top(before.lineIntegral),topBandAfter:top(exposed.lineIntegral)});
 }
 const close=forearmTarget(p,neutral,w,h,{...cfg,sidCm:70});
 assert.ok(close&&close.height>target.height,'The same target must respond to acquisition magnification');
 console.log(p.id,'complete joint target',target,'previously cropped tissue pixels',nearElbow.excluded,nearWrist.excluded);
}
