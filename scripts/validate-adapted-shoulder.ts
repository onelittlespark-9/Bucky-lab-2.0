import assert from 'node:assert/strict';
import {ADAPTED_SHOULDER_ID,initialShoulderSetup,referenceShoulderSetup,shoulderGeometry} from '../src/core/adapted-shoulder';
import {AXILLARY_SHOULDER_ID,axillaryShoulderGeometry,initialAxillarySetup,workedAxillarySetup} from '../src/core/axillary-shoulder';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';

assert.ok(!RADIOGRAPHIC_POSITIONS.some(p=>p.id===ADAPTED_SHOULDER_ID),'Do not add an exposure route before shared anatomy and image validation');
const approx=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-8,`${a} vs ${b}`);
for(const side of ['Left','Right'] as const){
 const standing=referenceShoulderSetup(side,'Standing');
 assert.ok(!shoulderGeometry(initialShoulderSetup(),side,'Standing').aligned);
 for(const posture of ['Standing','Seated'] as const){
  const g=referenceShoulderSetup(side,posture),p=shoulderGeometry(g,side,posture);
  assert.ok(p.aligned&&p.hits&&p.impact);
  assert.ok(p.target[2]<p.far[2]&&p.posterior>0&&p.posterior<35);
  assert.ok((side==='Left'?1:-1)*p.target[0]>100);
  assert.deepEqual(p.impact.map(Math.round),p.receiver.map(Math.round));
  assert.equal(p.receiver[2],0);
  approx(p.beamMiss,0);approx(p.detectorMiss,0);
  approx(p.direction[1]/p.direction[2],1);
  approx(Math.hypot(...p.direction),1);
  const tube=shoulderGeometry({...g,caudal:28},side,posture);
  assert.deepEqual(tube.receiver,p.receiver);assert.deepEqual(tube.target,p.target);
  assert.ok(tube.beamMiss>100&&!tube.hits);
  const bucky=shoulderGeometry({...g,buckyY:g.buckyY+50},side,posture);
  assert.deepEqual(bucky.target,p.target);assert.deepEqual(bucky.impact,p.impact);approx(bucky.detectorMiss,50);
  assert.ok(!bucky.aligned);
  const patient=shoulderGeometry({...g,bodyDepth:95},side,posture);
  assert.deepEqual(patient.source,p.source);assert.deepEqual(patient.receiver,p.receiver);
  assert.ok(patient.posterior<0&&!patient.aligned);
 }
 const up=shoulderGeometry(standing,side,'Standing'),chair=shoulderGeometry(standing,side,'Seated');
 assert.deepEqual(chair.impact,up.impact);assert.deepEqual(chair.receiver,up.receiver);
 approx(up.target[1]-chair.target[1],310);
 assert.ok(!chair.aligned&&chair.beamMiss>200);
 console.log(side+' shoulder: standing and seated reach the vertical Bucky with independent equipment and true caudal beam');
}

assert.ok(!RADIOGRAPHIC_POSITIONS.some(p=>p.id===AXILLARY_SHOULDER_ID),'Axillary schematic must not be an acquisition route');
for(const side of ['Left','Right'] as const){
 const initial=axillaryShoulderGeometry(side,initialAxillarySetup);
 assert.ok(!initial.aligned&&initial.jointMiss>100);
 const setup=workedAxillarySetup(),worked=axillaryShoulderGeometry(side,setup);
 assert.ok(worked.source[1]<worked.joint[1]&&worked.joint[1]<worked.receptor[1],'Beam travels from foot side towards the head');
 assert.ok(worked.aligned&&worked.hits);
 approx(worked.atJoint[0],worked.joint[0]);approx(worked.impact[0],worked.receptor[0]);
 const moved=axillaryShoulderGeometry(side,{...setup,receptorOffset:setup.receptorOffset+52});
 assert.deepEqual(moved.impact,worked.impact);assert.deepEqual(moved.source,worked.source);approx(moved.detectorMiss,52);
 const swung=axillaryShoulderGeometry(side,{...setup,medialAngleDeg:0});
 assert.deepEqual(swung.receptor,worked.receptor);assert.deepEqual(swung.joint,worked.joint);assert.ok(!swung.hits);
 const l=axillaryShoulderGeometry('Left',setup),r=axillaryShoulderGeometry('Right',setup);
 approx(l.impact[0],-r.impact[0]);approx(l.impact[1],r.impact[1]);
 console.log(side+' axillary: medial tube alignment and separate cranial receptor, independent of Garth');
}
