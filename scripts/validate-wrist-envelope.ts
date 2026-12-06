import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {atlasTorsoDisplay,decodeRegionalMesh,poseRegionalMesh,withRegionalEnvelope,type RegionalRegistration} from '../src/core/regional-mesh';
import {buildSoftTissueEnvelope} from '../src/core/soft-tissue-envelope';
import {projectElbow} from '../src/core/mesh-elbow';
import {regionalDetectorCm,regionalStartingPatientY} from '../src/core/detector-workspace';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';
import {surfaceTopology} from './pelvis-shared-candidate';

const raw=Uint8Array.from(await readFile('public/anatomy/regional/wrist.bin'));
const registration=JSON.parse(await readFile('public/anatomy/regional/wrist.json','utf8')) as RegionalRegistration;
const mesh={...decodeRegionalMesh(raw.buffer),registration};
const updated=withRegionalEnvelope(mesh),skin=updated.positions.subarray(mesh.positions.length);
assert.deepEqual(updated.positions.subarray(0,mesh.positions.length),mesh.positions);
assert.deepEqual(updated.layers.subarray(0,mesh.layers.length),mesh.layers);
const old=buildSoftTissueEnvelope(mesh.positions,mesh.layers,3);
const baseline={...updated,positions:Float32Array.from([...mesh.positions,...old]),layers:Uint16Array.from([...mesh.layers,...new Uint16Array(old.length/9).fill(mesh.structures)])};
function examiner(shell:Float32Array){
 const bin=(v:number)=>Math.floor(v/7),table=new Map<string,number[]>();
 for(let i=0;i<shell.length;i+=9){
  const q=[shell[i+1],shell[i+4],shell[i+7]],r=[shell[i+2],shell[i+5],shell[i+8]];
  for(let y=bin(Math.min(...q));y<=bin(Math.max(...q));y++)for(let z=bin(Math.min(...r));z<=bin(Math.max(...r));z++){
   const key=y+','+z;let bucket=table.get(key);if(!bucket){bucket=[];table.set(key,bucket);}bucket.push(i);
  }
 }
 return (x:number,y:number,z:number)=>{
  let hits=0;
  for(const i of table.get(bin(y)+','+bin(z))??[]){
   const ax=shell[i],ay=shell[i+1],az=shell[i+2],uy=shell[i+4]-ay,uz=shell[i+5]-az,vy=shell[i+7]-ay,vz=shell[i+8]-az;
   const d=uy*vz-uz*vy;if(Math.abs(d)<1e-9)continue;
   const u=((y-ay)*vz-(z-az)*vy)/d,v=(uy*(z-az)-uz*(y-ay))/d;
   if(u>=0&&v>=0&&u+v<=1&&ax+(shell[i+3]-ax)*u+(shell[i+6]-ax)*v>x)hits++;
  }
  return hits%2===1;
 };
}

function ripple(shell:Float32Array){
 const left=new Float32Array(121).fill(Infinity),right=new Float32Array(121).fill(-Infinity);
 for(let i=0;i<shell.length;i+=9)for(const [a,b] of [[i,i+3],[i+3,i+6],[i+6,i]]){
  const u=shell[a+1]+60,v=shell[b+1]+60;if(u===v)continue;
  for(let y=Math.max(0,Math.ceil(Math.min(u,v)));y<=Math.min(120,Math.floor(Math.max(u,v)));y++){
   const x=shell[a]+(y-u)/(v-u)*(shell[b]-shell[a]);left[y]=Math.min(left[y],x);right[y]=Math.max(right[y],x);
  }
 }
 const r=[left,right].flatMap(l=>Array.from(l.subarray(1,-1),(x,i)=>Math.abs(l[i]+l[i+2]-2*x))).sort((a,b)=>a-b);
 return r[Math.floor(r.length*.95)];
}
// Clip potentially low triangles against the detector's physical X/Y
// footprint before measuring their lowest point. Looking only at vertices
// already within that footprint misses intersecting boundary triangles.
function minReceptorZ(shell:Float32Array,w:number,h:number){
 type Point=[number,number,number];
 let best=Infinity;
 const bounds=[[0,1,w/2],[0,-1,w/2],[1,1,h/2],[1,-1,h/2]] as const;
 for(let i=0;i<shell.length;i+=9){
  if(Math.min(shell[i+2],shell[i+5],shell[i+8])>=best)continue;
  let polygon:Point[]=[[shell[i],shell[i+1],shell[i+2]],[shell[i+3],shell[i+4],shell[i+5]],[shell[i+6],shell[i+7],shell[i+8]]];
  for(const [a,sign,limit] of bounds){
   const kept:Point[]=[];
   for(let j=0;j<polygon.length;j++){
    const from=polygon[j],to=polygon[(j+1)%polygon.length];
    const d0=limit-sign*from[a],d1=limit-sign*to[a];
    if(d0>=0)kept.push(from);
    if((d0>=0)!==(d1>=0)){
     const t=d0/(d0-d1);
     kept.push([from[0]+t*(to[0]-from[0]),from[1]+t*(to[1]-from[1]),from[2]+t*(to[2]-from[2])]);
    }
   }
   polygon=kept;if(!polygon.length)break;
  }
  for(const p of polygon)best=Math.min(best,p[2]);
 }
 return best;
}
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
