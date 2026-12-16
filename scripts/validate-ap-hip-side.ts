import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decodeRegionalMesh,poseRegionalMesh,withRegionalEnvelope,hasRightApHip,type ApHipSide,type RegionalRegistration} from '../src/core/regional-mesh';
import {hipLandmarks} from '../src/core/adapted-hip';
import {projectElbow,type ElbowSettings,type ElbowModel,type PosedElbow} from '../src/core/mesh-elbow';
import {receptorPoint} from '../src/core/room-surface-projection';
const f='public/anatomy/regional/hip',raw=decodeRegionalMesh(new Uint8Array(readFileSync(f+'.bin')).buffer);
const registration=JSON.parse(readFileSync(f+'.json','utf8')) as RegionalRegistration;
const mesh=withRegionalEnvelope({...raw,registration});
assert.ok(hasRightApHip(mesh));
assert.equal(registration.hipMidlineX,-90);
const noElbow:ElbowModel={triangles:[],medial:[0,0,0],lateral:[1,0,0]};
const w=240,h=300,settings:ElbowSettings={view:'AP',rotation:0,flexion:0,patientX:0,patientY:0,kVp:73,mAs:25,sidCm:110,tubeAngleDeg:0,field:{x:0,y:0,width:w,height:h},detector:{grid:true,seed:4}};
const g={sidMm:1100,sourceDistanceMm:1100,tubeAngleDeg:0,detectorWidthMm:w,detectorHeightMm:h,beam:'vertical' as const,field:settings.field};
function pose(side:ApHipSide,angle=0,x=0){
 return poseRegionalMesh(mesh,'Hip','AP',angle,x,0,undefined,undefined,undefined,undefined,undefined,undefined,undefined,side);
}
function boneImage(p:PosedElbow,n:string){
 const layer=registration.bones.indexOf(n),ps:number[]=[];
 for(let i=0;i<p.layers.length;i++)if(p.layers[i]===layer)
  for(let j=i*9;j<i*9+9;j++)ps.push(p.positions[j]);
 assert.ok(ps.length>3000);
 const component={positions:Float32Array.from(ps),colours:new Float32Array(ps.length),layers:new Uint16Array(ps.length/9),boneOnly:true};
 return projectElbow(noElbow,settings,component,{width:w,height:h}).lineIntegral;
}
const left=pose('Left'),right=pose('Right');
assert.deepEqual(left.positions,poseRegionalMesh(mesh,'Hip','AP',0,0,0).positions);
assert.deepEqual(right.layers,left.layers);
const delta=right.positions[2]-left.positions[2];
for(let j=0;j<right.positions.length;j+=3){
 assert.ok(Math.abs(right.positions[j]-left.positions[j]-180)<.001);
 assert.equal(right.positions[j+1],left.positions[j+1]);
 assert.ok(Math.abs(right.positions[j+2]-left.positions[j+2]-delta)<.001);
}
const leftHead=hipLandmarks(mesh,'Left'),rightHead=hipLandmarks(mesh,'Right');
function headDetector(side:ApHipSide,p:PosedElbow,frame:ApHipSide=side){
 const m=side==='Left'?leftHead:rightHead;
 return receptorPoint([m.head[0]+m.midline+(frame==='Right'?180:0),m.head[2],m.head[1]+p.positions[2]-mesh.positions[2]],g);
}
assert.ok(Math.abs(headDetector('Left',left)[0])<40&&Math.abs(headDetector('Right',right)[0])<40);
assert.ok(Math.abs(headDetector('Right',left,'Left')[0])>120,'The opposing head is not centred on the original detector');
const nL='ta2-1360.l',nR='ta2-1360.r';
for(const side of ['Left','Right'] as const){
 const own=side==='Left'?nL:nR,op=side==='Left'?nR:nL;
 for(const yaw of [-15,0,15]){
  const p=pose(side,yaw);
  if(side==='Right')for(let i=2;i<p.positions.length;i+=3)assert.ok(p.positions[i]>=.249,'Native mesh stays above the table');
  const a=boneImage(p,own),b=boneImage(p,op);
  const target=a.reduce((n,v)=>n+Number(v>.1),0),other=b.reduce((n,v)=>n+Number(v>.1),0);
  const overlap=a.reduce((n,v,i)=>n+Number(v>.1&&b[i]>.1),0);
  assert.ok(target>2500&&other===0&&overlap===0,'No superimposed opposite femur in this AP setup');
  console.log(side,yaw,{target,other,overlap});
 }
}
for(const yaw of [-45,-30,30,45]){
 const p=pose('Right',yaw);
 for(let i=2;i<p.positions.length;i+=3)assert.ok(p.positions[i]>=.249,'Table clearance at extreme whole-patient yaw');
}
const a=projectElbow(noElbow,settings,left,{width:w,height:h}),b=projectElbow(noElbow,settings,right,{width:w,height:h});
assert.deepEqual(a.fieldMask,b.fieldMask);
assert.ok(a.lineIntegral.reduce((n,v,i)=>n+Number(Math.abs(v-b.lineIntegral[i])>.05),0)>15000);
const invalid={...mesh,registration:{...registration,hipMidlineX:undefined}};
assert.equal(hasRightApHip(invalid),false);
assert.throws(()=>poseRegionalMesh(invalid,'Hip','AP',0,0,0,undefined,undefined,undefined,undefined,undefined,undefined,undefined,'Right'),/bilateral model/);
console.log('Source head positions relative to detector centre:',headDetector('Left',left),headDetector('Right',right), 'opposite head in legacy field:', headDetector('Right',left,'Left'));
