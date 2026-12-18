import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {lowerLegJointBounds,lowerLegEndCoverage} from '../src/core/lower-leg-joint-coverage';
import {decodeRegionalMesh,poseRegionalMesh,withRegionalEnvelope,type RegionalRegistration} from '../src/core/regional-mesh';
import {teachingTarget,intersection} from '../src/core/manual-exposure';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';
import {projectElbow,type ElbowModel,type ElbowSettings} from '../src/core/mesh-elbow';

const root='public/anatomy/regional/tibia-fibula';
const reg=JSON.parse(readFileSync(root+'.json','utf8')) as RegionalRegistration;
const raw=decodeRegionalMesh(Uint8Array.from(readFileSync(root+'.bin')).buffer);
const mesh=withRegionalEnvelope({...raw,registration:reg});
const w=350,h=430,full={x:0,y:0,width:w,height:h};
const s:ElbowSettings={view:'AP',rotation:0,flexion:0,patientX:0,patientY:6,kVp:70,mAs:5,sidCm:110,field:full};
const dummy:ElbowModel={triangles:[],medial:[0,0,0],lateral:[1,0,0]};
for(const id of ['tibfib-ap','tibfib-lateral']){
 const exam=RADIOGRAPHIC_POSITIONS.find(p=>p.id===id)!;
 const p=poseRegionalMesh(mesh,'Tibia/fibula',exam.projection,0,0,6);
 const old=teachingTarget(exam,p,w,h,s),now=teachingTarget(exam,p,w,h,s,undefined,reg.bones);
 assert.deepEqual(now.field,old.field);
 assert.ok(now.lowerLegEnds);
 assert.equal(teachingTarget(exam,p,w,h,s,undefined,[]).lowerLegEnds,undefined);
 const {knee,ankle}=now.lowerLegEnds;
 assert.equal(intersection(old.field,old.field)/(old.field.width*old.field.height),1);
 assert.equal(lowerLegEndCoverage(knee,old.field,w,h),'off-receptor');
 assert.equal(lowerLegEndCoverage(ankle,old.field,w,h),'clipped');
 assert.equal(lowerLegEndCoverage(knee,full,w,h),'off-receptor');
 assert.equal(lowerLegEndCoverage(ankle,full,w,h),'fits');
 const a=projectElbow(dummy,{...s,field:old.field},p,{width:w,height:h});
 const b=projectElbow(dummy,s,p,{width:w,height:h});
 let recovered=0;
 for(let i=0;i<a.fieldMask.length;i++){
  if(a.fieldMask[i])assert.equal(a.lineIntegral[i],b.lineIntegral[i]);
  const x=i%w+.5,y=Math.floor(i/w)+.5;
  if(x>=ankle.x&&x<ankle.x+ankle.width&&y>=ankle.y&&y<ankle.y+ankle.height&&!a.fieldMask[i]&&b.lineIntegral[i]>.05)recovered++;
 }
 assert.ok(recovered>1000);
 const moved=poseRegionalMesh(mesh,'Tibia/fibula',exam.projection,0,0,-32);
 const ends=lowerLegJointBounds(moved,reg.bones,w,h,1100,0)!;
 assert.equal(lowerLegEndCoverage(ends.knee,full,w,h),'fits');
 assert.equal(lowerLegEndCoverage(ends.ankle,full,w,h),'off-receptor');
 console.log(id,{kneeTop:knee.y,ankleBottom:ankle.y+ankle.height,recovered});
}
const witness={x:100,y:390,width:12,height:14.41};
assert.equal(lowerLegEndCoverage(witness,{...full,height:404.5},w,h),'clipped');
assert.equal(lowerLegEndCoverage(witness,{...full,height:404.6},w,h),'fits');
assert.equal(lowerLegEndCoverage(witness,{...full,height:380},w,h),'outside-field');
assert.equal(lowerLegEndCoverage(witness,{...full,width:0},w,h),'outside-field');
