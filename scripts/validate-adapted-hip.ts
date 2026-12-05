import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {decodeRegionalMesh,withRegionalEnvelope,type RegionalRegistration} from '../src/core/regional-mesh';
import {detectorLocal,hipLandmarks,hipPatientPoint,initialHipSetup,projectHipDetector,referenceHipSetup,setupGeometry,trolleyPoint,type V} from '../src/core/adapted-hip';
const dir='public/anatomy/regional/hip';
const bin=await readFile(dir+'.bin'),registration=JSON.parse(await readFile(dir+'.json','utf8')) as RegionalRegistration;
const mesh=withRegionalEnvelope({...decodeRegionalMesh(bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.byteLength) as ArrayBuffer),registration});
function near(a:number,b:number){assert.ok(Math.abs(a-b)<1e-6,`${a} ≠ ${b}`);}
function pair(a:number[],b:number[]){assert.equal(a.length,b.length);a.forEach((v,i)=>near(v,b[i]));}
for(const side of ['Left','Right'] as const){
 const m=hipLandmarks(mesh,side),start=initialHipSetup(side,m),ref=referenceHipSetup(side,m);
 const a=setupGeometry(ref,side,m),bad=setupGeometry(start,side,m);
 assert.ok(bad.targetError>20&&bad.incidence>15,'Exercise must start misaligned');
 assert.ok(Math.abs(ref.tubeYaw)<57&&Math.abs(ref.tubeZ)<900&&Math.abs(ref.receiverZ)<900);
 assert.ok(a.sid>700&&a.sid<1400,'Reference position should fit the virtual room');
 for(const n of [a.targetError,a.detectorError,a.incidence,a.neckError])near(n,0);
 assert.equal(a.ray[1],0,'True cross-table central ray is horizontal');
 assert.equal(a.towardSource[1],0,'An upright detector has a horizontal normal');
 assert.ok(Math.sign(a.target[0])===(side==='Left'?1:-1));
 const apex:V=[m.head[0]+m.midline,m.head[2],m.head[1]];
 pair(hipPatientPoint(apex,ref,m),a.target);
 pair(projectHipDetector(detectorLocal(a.target,a),a),[0,0]);
 const trolleyOnly={...ref,x:ref.x+36,height:ref.height+32,z:ref.z+22,yaw:18};
 const moved=setupGeometry(trolleyOnly,side,m);
 assert.deepEqual(moved.centre,a.centre);assert.deepEqual(moved.source,a.source);
 assert.deepEqual(moved.ray,a.ray);assert.deepEqual(moved.impact,a.impact);
 assert.notDeepEqual(moved.target,a.target);
 assert.ok(moved.targetError>=32,'Raised patient must miss the fixed beam by at least the height shift');
 const p:V=[m.midline,-20,m.posterior];pair(hipPatientPoint(p,trolleyOnly,m),trolleyPoint([0,0,-20],trolleyOnly));
 const a2=hipPatientPoint([m.midline+55,-135,m.posterior+44],trolleyOnly,m),p2=hipPatientPoint(p,trolleyOnly,m);
 near(Math.hypot(...a2.map((x,i)=>x-p2[i])),Math.hypot(55,-115,44)); // rigid trolley
 const detectorOnly={...ref,receiverYaw:ref.receiverYaw+22,receiverY:ref.receiverY+35};
 const movedDetector=setupGeometry(detectorOnly,side,m);
 assert.deepEqual(movedDetector.source,a.source);assert.deepEqual(movedDetector.target,a.target);
 assert.equal(movedDetector.ray[1],0);near(movedDetector.detectorError,35);near(movedDetector.incidence,22);
 const tubeOnly=setupGeometry({...ref,tubeYaw:ref.tubeYaw+10,tubeY:ref.tubeY+25},side,m);
 assert.deepEqual(tubeOnly.target,a.target);assert.deepEqual(tubeOnly.centre,a.centre);
 assert.ok(tubeOnly.targetError>25&&tubeOnly.detectorError>30);
 console.log(side,'hip centred on its native mesh; trolley, detector and tube are independent');
}
