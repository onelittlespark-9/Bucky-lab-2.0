import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';
import {regionalDetectorCm} from '../src/core/detector-workspace';
import {forearmTarget,intersection,teachingTarget,type Field} from '../src/core/manual-exposure';
import {decodeRegionalMesh,withRegionalEnvelope,poseRegionalMesh,type RegionalRegistration} from '../src/core/regional-mesh';
import {projectElbow,type ElbowSettings,type ElbowModel} from '../src/core/mesh-elbow';

const buf=await readFile('public/anatomy/regional/forearm.bin');
const registration=JSON.parse(await readFile('public/anatomy/regional/forearm.json','utf8')) as RegionalRegistration;
const mesh=withRegionalEnvelope({...decodeRegionalMesh(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength) as ArrayBuffer),registration});
const dummy:ElbowModel={triangles:[],medial:[0,0,0],lateral:[1,0,0]};
for(const p of RADIOGRAPHIC_POSITIONS.filter(p=>p.region==='Forearm')){
 const [w,h]=regionalDetectorCm(p).map(v=>10*v);
 assert.deepEqual([w,h],[300,400]);
 const full={x:0,y:0,width:w,height:h};
 const old={x:(w-240)/2,y:(h-300)/2,width:240,height:300};
 const cfg:ElbowSettings={view:'AP',rotation:0,flexion:0,patientX:0,patientY:0,kVp:p.exposure.kVp,mAs:p.exposure.mAs,sidCm:p.exposure.sidCm,tubeAngleDeg:p.tubeAngleDeg,field:full};
 const neutral=poseRegionalMesh(mesh,'Forearm',p.projection,0,0,0);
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
 const close=forearmTarget(p,neutral,w,h,{...cfg,sidCm:70});
 assert.ok(close&&close.height>target.height,'The same target must respond to acquisition magnification');
 console.log(p.id,'complete joint target',target,'previously cropped tissue pixels',nearElbow.excluded,nearWrist.excluded);
}
