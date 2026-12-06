import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {atlasTorsoDisplay,decodeRegionalMesh,poseRegionalMesh,withRegionalEnvelope,type RegionalRegistration} from '../src/core/regional-mesh';
import {buildSoftTissueEnvelope} from '../src/core/soft-tissue-envelope';
import {projectElbow} from '../src/core/mesh-elbow';
import {regionalDetectorCm,regionalStartingPatientY} from '../src/core/detector-workspace';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';
import {surfaceTopology} from './pelvis-shared-candidate';
import {examiner,ripple,minReceptorZ} from './limb-surface-checks';

const raw=Uint8Array.from(await readFile('public/anatomy/regional/wrist.bin'));
const registration=JSON.parse(await readFile('public/anatomy/regional/wrist.json','utf8')) as RegionalRegistration;
const mesh={...decodeRegionalMesh(raw.buffer),registration};
const updated=withRegionalEnvelope(mesh),skin=updated.positions.subarray(mesh.positions.length);
assert.deepEqual(updated.positions.subarray(0,mesh.positions.length),mesh.positions);
assert.deepEqual(updated.layers.subarray(0,mesh.layers.length),mesh.layers);
const old=buildSoftTissueEnvelope(mesh.positions,mesh.layers,3);
const baseline={...updated,positions:Float32Array.from([...mesh.positions,...old]),layers:Uint16Array.from([...mesh.layers,...new Uint16Array(old.length/9).fill(mesh.structures)])};
const topology=surfaceTopology(skin);
assert.equal(topology.components,1);
assert.ok(topology.triangles<210000);
console.log('Closed wrist topology',topology);
const hinge=registration.hinge!;
const inWristTarget=(layer:number,nativeY:number)=>{
 const name=registration.bones[layer];
 if(layer<2)return nativeY>=hinge.pivot[1]-45;
 if(/^ta2-125\d\.l$/.test(name))return true;
 return (name.includes('metacarpal')||name==='ta2-1269.l')&&nativeY<=hinge.pivot[1]+55;
};
const firstTissue=mesh.layers.findIndex(l=>l>=mesh.boneCount);
const dummy={triangles:[],medial:[0,0,0] as [number,number,number],lateral:[1,0,0] as [number,number,number]};
for(const view of ['PA','Lateral'] as const)for(const flexion of [0,20,-20]){
 const p=RADIOGRAPHIC_POSITIONS.find(p=>p.id==='wrist-'+view.toLowerCase())!;
 const [w,h]=regionalDetectorCm(p),detector={width:w*10,height:h*10},sid=p.exposure.sidCm*10;
 const y=regionalStartingPatientY('Wrist'),x=0;
 const poses=[baseline,updated].map(m=>poseRegionalMesh(m,'Wrist',view,0,x,y,flexion,hinge.distalLayers,hinge.pivot,hinge.axis,hinge.distalDirection));
 const records=poses.map(pose=>{
  const shell=pose.positions.subarray(mesh.positions.length),ray=examiner(shell),p95=ripple(shell);
  const counts=Object.fromEntries(registration.bones.map(name=>[name,[0,0]]));
  let clip=0,minMargin=Infinity,minZ=Infinity,xRange=[Infinity,-Infinity],yRange=[Infinity,-Infinity],skinMin=Infinity;
  for(let j=0;j<firstTissue*9;j+=3){
   const layer=pose.layers[Math.floor(j/9)],rec=counts[registration.bones[layer]];
   const [x,y,z]=pose.positions.subarray(j,j+3);rec[0]++;rec[1]+=Number(!ray(x,y+.0001871,z+.0002789));
   if(!inWristTarget(layer,mesh.positions[j+1]))continue;
   const m=sid/(sid-z),margin=Math.min(w*5-Math.abs(m*x),h*5-Math.abs(m*y));
   xRange=[Math.min(xRange[0],m*x),Math.max(xRange[1],m*x)];yRange=[Math.min(yRange[0],m*y),Math.max(yRange[1],m*y)];minMargin=Math.min(minMargin,margin);minZ=Math.min(minZ,z);clip+=Number(margin<0);
  }
  for(let i=2;i<shell.length;i+=3)skinMin=Math.min(skinMin,shell[i]);
  const skinInDetectorMin=minReceptorZ(shell,detector.width,detector.height);
  return {p95,clip,minMargin,minZ,xRange,yRange,skinMin,skinInDetectorMin,escaped:Object.entries(counts).filter(([,c])=>c[1]),total:Object.values(counts).reduce((n,c)=>n+c[0],0)};
 });
 console.log(view,flexion,JSON.stringify(records));
 assert.equal(records[1].escaped.length,0,'Contain all source bone samples in PA and lateral at each hinge setting');
 assert.equal(records[1].clip,0,'Retain all eight carpals, distal forearm and proximal metacarpals');
 assert.ok(records[1].skinInDetectorMin>4&&records[1].minMargin>15,'Maintain physical receptor clearance');
 assert.ok(records[1].p95<records[0].p95*.16,'Remove grid ripples across a 120 mm wrist band');
 const dz=poses[1].positions[2]-poses[0].positions[2];
 assert.ok(Math.abs(dz)<5);
 for(let i=0;i<firstTissue*9;i++)
  assert.ok(Math.abs(poses[1].positions[i]-poses[0].positions[i]-(i%3===2?dz:0))<.00018);
 const opaque=atlasTorsoDisplay(poses[1],updated.registration!,true,1);
 const internal=atlasTorsoDisplay(poses[1],updated.registration!,true,0);
 assert.equal(opaque.positions.length,0);
 assert.deepEqual(opaque.skin.positions,poses[1].positions.subarray(mesh.positions.length));
 assert.deepEqual(opaque.skin.positions,internal.skin.positions);
 assert.deepEqual(internal.positions,poses[1].positions.subarray(0,mesh.positions.length));
 const settings={view:'AP' as const,rotation:0,flexion,patientX:x,patientY:y,kVp:p.exposure.kVp,mAs:p.exposure.mAs,sidCm:p.exposure.sidCm,field:{x:0,y:0,...detector}};
 const [before,after]=poses.map(pose=>projectElbow(dummy,settings,pose,detector));
 assert.deepEqual(after.fieldMask,before.fieldMask);
 assert.ok(after.lineIntegral.some((v,i)=>Math.abs(v-before.lineIntegral[i])>.15),'Shared exterior affects acquired soft-tissue edges');
}
