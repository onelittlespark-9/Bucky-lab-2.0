import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decodeRegionalMesh,poseRegionalMesh,withRegionalEnvelope,type RegionalRegistration} from '../src/core/regional-mesh';
import {nearestSkinInFootprint} from '../src/core/lateral-detector-contact';
import {detectorHousing} from '../src/core/room-geometry';
import {supportUprightShoulder} from '../src/core/upright-shoulder-support';
import {projectElbow,type ElbowSettings} from '../src/core/mesh-elbow';

const path='public/anatomy/regional/shoulder';
const source=decodeRegionalMesh(new Uint8Array(readFileSync(path+'.bin')).buffer);
const registration=JSON.parse(readFileSync(path+'.json','utf8')) as RegionalRegistration;
const mesh=withRegionalEnvelope({...source,registration});
const g={beam:'horizontal' as const,detectorWidthMm:240,detectorHeightMm:300};
const housing=detectorHousing(g),depth=(v:Float32Array)=>nearestSkinInFootprint(v,housing)?.[2];
const neutral=poseRegionalMesh(mesh,'Shoulder','AP',0,0,0);
assert.equal(supportUprightShoulder(neutral,g).pose,neutral);
let corrected=0,controls=0;
const dummy={triangles:[],medial:[0,0,0] as [number,number,number],lateral:[1,0,0] as [number,number,number]};
for(const angle of [-45,-40,-30,0,30,40,45])for(const x of [-100,0,100])for(const y of [-100,0,100]){
 const initial=poseRegionalMesh(mesh,'Shoulder','AP',angle,x,y);
 const z0=depth(initial.positions),{pose,correctionMm}=supportUprightShoulder(initial,g);
 const z1=depth(pose.positions),j0=initial.shoulderJoint!,j1=pose.shoulderJoint!;
 if(correctionMm===0){assert.equal(pose,initial);if(z0!==undefined)assert.ok(z0>=.25);controls++;continue;}
 assert.ok(z0!==undefined&&z0<.25);
 assert.ok(z1!==undefined&&Math.abs(z1-.25)<.001);
 assert.ok(Math.abs(j1[2]-j0[2]-correctionMm)<1e-8&&j1[0]===j0[0]&&j1[1]===j0[1]);
 for(let i=0;i<pose.positions.length;i+=3){
  assert.equal(pose.positions[i],initial.positions[i]);assert.equal(pose.positions[i+1],initial.positions[i+1]);
  assert.ok(Math.abs(pose.positions[i+2]-initial.positions[i+2]-correctionMm)<.001);
 }
 if(angle===40&&x===0&&y===0){
  const settings:ElbowSettings={view:'AP',rotation:angle,flexion:0,patientX:0,patientY:0,kVp:60,mAs:4,sidCm:110,field:{x:0,y:0,width:240,height:300}};
  const a=projectElbow(dummy,settings,initial,{width:240,height:300});
  const b=projectElbow(dummy,settings,pose,{width:240,height:300});
  assert.deepEqual(a.fieldMask,b.fieldMask);
  assert.ok(b.lineIntegral.some((v,i)=>Math.abs(v-a.lineIntegral[i])>.01));
  console.log({angle,initial:z0,corrected:z1,correctionMm});
 }
 corrected++;
}
assert.ok(corrected>0&&controls>0);
console.log({tested:corrected+controls,corrected,controls});
