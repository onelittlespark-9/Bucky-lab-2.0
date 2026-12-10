import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decodeRegionalMesh,poseRegionalMesh,withRegionalEnvelope,type RegionalRegistration} from '../src/core/regional-mesh';
import {supportMeshOnTable} from '../src/core/mesh-table-support';
import {nearestSkinInFootprint} from '../src/core/lateral-detector-contact';
import {detectorHousing,roomTabletop} from '../src/core/room-geometry';
import {forearmTarget,intersection} from '../src/core/manual-exposure';
import {projectElbow,type ElbowSettings} from '../src/core/mesh-elbow';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';
import {examiner} from './limb-surface-checks';
import {surfaceTopology} from './pelvis-shared-candidate';

const p=RADIOGRAPHIC_POSITIONS.find(x=>x.id==='forearm-lateral')!;
assert.equal(p.pose.leftElbow.flexion,90);
const source='public/anatomy/regional/forearm';
const registration=JSON.parse(readFileSync(source+'.json','utf8')) as RegionalRegistration;
assert.ok(registration.forearmHinge);
const mesh=withRegionalEnvelope({...decodeRegionalMesh(Uint8Array.from(readFileSync(source+'.bin')).buffer),registration});
const geometry={beam:'vertical' as const,detectorWidthMm:300,detectorHeightMm:400};
const [width,height]=[geometry.detectorWidthMm,geometry.detectorHeightMm];
const field={x:0,y:0,width,height};
const housing=detectorHousing(geometry),table=roomTabletop(geometry,false);
const layers=['ta2-1180.l','ta2-1210.l','ta2-1230.l'].map(n=>registration.bones.indexOf(n));
assert.ok(layers.every(x=>x>=0));
const indices=(layer:number)=>{
 const list:number[]=[];
 for(let i=0;i<mesh.layers.length;i++)if(mesh.layers[i]===layer)list.push(i*9,i*9+3,i*9+6);
 return list;
};
const native=layers.map(indices);
const coords=(data:Float32Array,i:number)=>[data[i],data[i+1],data[i+2]] as const;
const make=(bend:number,yaw=0,x=0,y=0)=>supportMeshOnTable(poseRegionalMesh(mesh,'Forearm','Lateral',yaw,x,y,bend),geometry).pose;
const cfg:ElbowSettings={view:'AP',flexion:0,rotation:0,patientX:0,patientY:0,kVp:p.exposure.kVp,mAs:p.exposure.mAs,sidCm:p.exposure.sidCm,field,detector:{grid:false,seed:1,quantumNoise:false}};
const neutral=make(0),bent=make(90);
assert.equal(bent.layers,neutral.layers);
const shellStart=mesh.layers.findIndex(l=>l===mesh.structures-1)*9;
assert.ok(shellStart>0);
const insideSkin=examiner(bent.positions.subarray(shellStart));
const near=mesh.positions;
const touch=(a:number[],b:number[])=>Math.hypot(...a.map((v,k)=>v-b[k]));
const boneShape=(data:Float32Array,k:number)=>Float32Array.from(native[k].flatMap(i=>Array.from(coords(data,i))));
const [humerus,radius,ulna]=native;
const atJoint=native.map(v=>v.filter(i=>Math.abs(near[i+1]-registration.forearmHinge!.pivot[1])<58));
let escaped=0;
for(const layer of native)for(const i of layer){
 const [x,y,z]=coords(bent.positions,i);
 escaped+=Number(!insideSkin(x,y+.00013,z+.00028));
}
assert.equal(escaped,0,'No sampled humerus, radius or ulna vertex may protrude through the bent skin');
const surface=surfaceTopology(bent.positions.subarray(shellStart));
assert.equal(surface.components,1);
const extendedSurface=surfaceTopology(neutral.positions.subarray(shellStart));
const volumeRatio=surface.volumeMm3/extendedSurface.volumeMm3;
assert.ok(volumeRatio>.88&&volumeRatio<1.12);
for(const layer of [radius,ulna])for(const i of layer){
 assert.equal(bent.positions[i],neutral.positions[i]);
 assert.equal(bent.positions[i+1],neutral.positions[i+1]);
 assert.ok(Math.abs((bent.positions[i+2]-neutral.positions[i+2])-(bent.positions[layer[0]+2]-neutral.positions[layer[0]+2]))<.0001);
}
for(let i=32;i<humerus.length;i+=113){
 const x=humerus[i],y=humerus[i-32];
 assert.ok(Math.abs(touch([...coords(bent.positions,x)],[...coords(bent.positions,y)])-touch([...coords(neutral.positions,x)],[...coords(neutral.positions,y)]))<.00015);
}
const fixed=forearmTarget(p,bent,width,height,cfg),baseline=forearmTarget(p,neutral,width,height,cfg);
assert.ok(fixed&&baseline&&bent.forearmDistalHumerusVertices?.size);
assert.ok(Math.abs(intersection(field,fixed)-fixed.width*fixed.height)<1e-6);
const measureLinks=(arm:typeof bent)=>[1,2].map(k=>{
 let d=Infinity;
 for(const a of atJoint[0].filter((_,i)=>i%5===0))for(const b of atJoint[k].filter((_,i)=>i%2===0))
  d=Math.min(d,touch([...coords(arm.positions,a)],[...coords(arm.positions,b)]));
 return d;
});
const links=measureLinks(bent),neutralLinks=measureLinks(neutral);
assert.ok(links[0]-neutralLinks[0]>12&&links[1]<4,'Record why this source remains in the review gate');
let poseCount=0,minimum=Infinity,largestOverlap=0;
for(let bend=5;bend<=90;bend+=5){
 const pose=make(bend);
 let overlaps=0;
 const testers=native.map((_,k)=>examiner(boneShape(pose.positions,k)));
 for(const other of [1,2]){
  for(const i of atJoint[0]){const [x,y,z]=coords(pose.positions,i);overlaps+=Number(testers[other](x,y+.000193,z+.000289));}
  for(const i of atJoint[other]){const [x,y,z]=coords(pose.positions,i);overlaps+=Number(testers[0](x,y+.000193,z+.000289));}
 }
 largestOverlap=Math.max(largestOverlap,overlaps);
 for(const yaw of [-45,-20,0,20,45]){
  const positioned=make(bend,yaw);
  for(const box of [housing,table]){
   const z=nearestSkinInFootprint(positioned.positions,box)?.[2];
   if(z!==undefined){const gap=z-box.centre[2]-box.size[2]/2;minimum=Math.min(minimum,gap);assert.ok(gap>.249);}
  }
  poseCount++;
 }
}
assert.equal(largestOverlap,0,'These witnesses test sampled bone intrusion, not complete triangle intersection');
const dummy={triangles:[],medial:[0,0,0] as [number,number,number],lateral:[1,0,0] as [number,number,number]};
const a=projectElbow(dummy,cfg,neutral,{width,height}),b=projectElbow(dummy,cfg,bent,{width,height});
assert.deepEqual(a.fieldMask,b.fieldMask);
const changed=b.lineIntegral.reduce((n,x,i)=>n+Number(Math.abs(x-a.lineIntegral[i])>.01),0);
assert.ok(changed>2000);
const ap=(angle:number)=>poseRegionalMesh(mesh,'Forearm','AP',0,0,0,angle);
assert.deepEqual(ap(90).positions,ap(0).positions);
console.log({poseCount,minimum,links,neutralLinks,largestOverlap,surface,volumeRatio,changed,fixed,baseline});
