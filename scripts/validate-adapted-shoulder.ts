import assert from 'node:assert/strict';
import {ADAPTED_SHOULDER_ID,initialShoulderSetup,referenceShoulderSetup,shoulderGeometry,SHOULDER_CHAIR} from '../src/core/adapted-shoulder';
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
 const seated=referenceShoulderSetup(side,'Seated'),low=shoulderGeometry(seated,side,'Seated');
 const changed={...seated,seatHeight:520},high=shoulderGeometry(changed,side,'Seated');
 for(const [a,b] of [[low.target,high.target],[low.far,high.far],[low.body,high.body]]){
  approx(b[1]-a[1],65);approx(b[0],a[0]);approx(b[2],a[2]);
 }
 assert.deepEqual(high.source,low.source);assert.deepEqual(high.receiver,low.receiver);assert.deepEqual(high.impact,low.impact);
 approx(high.beamMiss,65/Math.sqrt(2));approx(high.detectorMiss,0);assert.ok(!high.aligned);
 const re=referenceShoulderSetup(side,'Seated',520),back=shoulderGeometry(re,side,'Seated');
 assert.equal(back.seatHeight,520);approx(re.tubeY-seated.tubeY,65);approx(re.buckyY-seated.buckyY,65);
 assert.ok(back.aligned);approx(back.beamMiss,0);approx(back.detectorMiss,0);
 assert.equal(shoulderGeometry({...changed,seatHeight:-500},side,'Seated').seatHeight,SHOULDER_CHAIR.minMm);
 assert.equal(shoulderGeometry({...changed,seatHeight:NaN},side,'Seated').seatHeight,SHOULDER_CHAIR.defaultMm);
 assert.deepEqual(shoulderGeometry(seated,side,'Standing'),shoulderGeometry(changed,side,'Standing'));
 const up=shoulderGeometry(standing,side,'Standing'),chair=shoulderGeometry(standing,side,'Seated');
 assert.deepEqual(chair.impact,up.impact);assert.deepEqual(chair.receiver,up.receiver);
 approx(up.target[1]-chair.target[1],310);
 assert.ok(!chair.aligned&&chair.beamMiss>200);
 console.log(side+' shoulder: standing and seated reach the vertical Bucky with independent equipment and true caudal beam');
}
