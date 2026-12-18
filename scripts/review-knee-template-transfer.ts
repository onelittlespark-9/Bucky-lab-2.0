// Offline hypothesis test only. Never imports into the runtime.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {femurFitAngles,femurFitProfiles,femurFitStartMm,femurFitStepMm} from '../src/core/femur-fit-profiles';
import {decodeRegionalMesh,withRegionalEnvelope,poseRegionalMesh,type RegionalRegistration} from '../src/core/regional-mesh';
import {supportMeshOnTable} from '../src/core/mesh-table-support';
import {projectElbow,type ElbowSettings,type ElbowModel} from '../src/core/mesh-elbow';
import {examiner} from './limb-surface-checks';

const path='public/anatomy/regional/knee';
const binary=readFileSync(path+'.bin'),meta=readFileSync(path+'.json');
const hash=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex');
assert.equal(hash(binary),'ba9482acd10c3c484c8624f00567da19336534e7648bddca000b5997b5c2a088');
assert.equal(hash(meta),'28c04dbb312062c7021877c60765249068412465d5ead5fc2d67b7e34e8d7966');
const reg=JSON.parse(meta.toString()) as RegionalRegistration;
assert.equal(reg.region,'Knee');
const raw={...decodeRegionalMesh(Uint8Array.from(binary).buffer),registration:reg};
const base=withRegionalEnvelope(raw),shell=base.positions.subarray(raw.positions.length),hinge=reg.hinge!;
const start=-120,step=4,n=61;
function outlines(t:Float32Array,angle=0,origin=start,stride=step,rows=n){
 const rad=angle*Math.PI/180,c=Math.cos(rad),s=Math.sin(rad);
 const lo=new Float64Array(rows).fill(Infinity),hi=new Float64Array(rows).fill(-Infinity);
 for(let i=0;i<t.length;i+=9)for(const [a,b] of [[i,i+3],[i+3,i+6],[i+6,i]]){
  const y0=t[a+1],y1=t[b+1];
  if(y0===y1)continue;
  for(let j=Math.max(0,Math.ceil((Math.min(y0,y1)-origin)/stride));j<Math.min(rows,Math.ceil((Math.max(y0,y1)-origin)/stride));j++){
   const f=(origin+j*stride-y0)/(y1-y0),x=c*(t[a]+(t[b]-t[a])*f)-s*(t[a+2]+(t[b+2]-t[a+2])*f);
   lo[j]=Math.min(lo[j],x);hi[j]=Math.max(hi[j],x);
  }
 }
 assert.ok(lo.every(Number.isFinite)&&hi.every(Number.isFinite),'Contour rows must cross the shell');
 return {lo,hi};
}
const ap=outlines(shell),lat=outlines(shell,-90);
const weights=[1,2,3,4,5,4,3,2,1];
const smooth=(a:Float64Array,j:number)=>weights.reduce((v,w,k)=>v+w*a[Math.max(0,Math.min(n-1,j+k-4))],0)/25;
const rows=Array.from({length:n},(_,j)=>{
 const x=[smooth(ap.lo,j),smooth(ap.hi,j)],z=[smooth(lat.lo,j),smooth(lat.hi,j)];
 return [(x[0]+x[1])/2,(z[0]+z[1])/2,(x[1]-x[0])/2,(z[1]-z[0])/2];
});
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
function candidate(strength:number,outwardOnly:boolean){
 const out=base.positions.slice(),band=85;
 for(let i=raw.positions.length;i<out.length;i+=3){
  const [x,y,z]=out.subarray(i,i+3),dist=y-hinge.pivot[1];
  if(Math.abs(dist)>=band)continue;
  const row=(y-start)/step;
  const j=Math.floor(row);
  const [cx,cz,sx,sz]=rows[j].map((v,k)=>lerp(v,rows[j+1][k],row-j));
  const u=(x-cx)/sx,v=(z-cz)/sz,r=Math.hypot(u,v);
  if(r<.12)continue;
  // Donor row -225 mm is the knee section in the shipped Femur fit.
  const donor=(-225+dist-femurFitStartMm)/femurFitStepMm;
  const a=Math.floor(donor),fa=donor-a;
  const polar=(Math.atan2(v,u)*femurFitAngles/(2*Math.PI)+femurFitAngles)%femurFitAngles;
  const b=Math.floor(polar),fb=polar-b;
  const q=(k:number)=>lerp(femurFitProfiles[a][4+k],femurFitProfiles[a+1][4+k],fa);
  const target=lerp(q(b),q((b+1)%femurFitAngles),fb);
  const t=1-Math.abs(dist)/band,blend=t*t*(3-2*t);
  const change=outwardOnly?Math.max(0,target-r):target-r;
  const scale=1+strength*blend*change/r;
  out[i]=cx+(x-cx)*scale;out[i+2]=cz+(z-cz)*scale;
 }
 assert.deepEqual(out.subarray(0,raw.positions.length),raw.positions);
 return {...base,positions:out};
}
function rough(t:Float32Array){
 return [0,30,60,90,120,150].map(angle=>{
  const {lo,hi}=outlines(t,angle,Math.ceil(hinge.pivot[1])-45,1,91);
  const delta=[lo,hi].flatMap(a=>Array.from(a.subarray(1,-1),(v,i)=>Math.abs(a[i]+a[i+2]-2*v))).sort((a,b)=>a-b);
  return Number(delta[Math.floor(.95*delta.length)].toFixed(5));
 });
}
const pose=(m:typeof base,flex:number)=>poseRegionalMesh(m,'Knee','AP',0,0,0,flex,hinge.distalLayers,hinge.pivot,hinge.axis,hinge.distalDirection);
const offsets:number[]=[];
for(let i=0;i<raw.positions.length;i+=3)if(Math.abs(raw.positions[i+1]-hinge.pivot[1])<90)offsets.push(i);
function membership(p:Float32Array){
 const inside=examiner(p.subarray(raw.positions.length));
 return Uint8Array.from(offsets,i=>Number(inside(p[i],p[i+1]+.0001871,p[i+2]+.0002789)));
}
const angles=[0,15,25,45,60,90,110];
const old=new Map(angles.map(a=>[a,membership(pose(base,a).positions)]));
console.log(JSON.stringify({binary:hash(binary),metadata:hash(meta),rough:rough(shell),testedVertexRecords:offsets.length},null,2));
for(const [strength,outwardOnly] of [[.35,false],[.65,false],[.65,true]] as const){
 const next=candidate(strength,outwardOnly);
 const results=angles.map(angle=>{
  const a=old.get(angle)!,b=membership(pose(next,angle).positions);
  let lostBone=0,lostSoft=0,gainedBone=0,baselineOutsideBone=0;
  for(let j=0;j<a.length;j++){
   const bone=raw.layers[Math.floor(offsets[j]/9)]<raw.boneCount;
   if(bone&&!a[j])baselineOutsideBone++;
   if(a[j]&&!b[j])bone?lostBone++:lostSoft++;
   if(bone&&!a[j]&&b[j])gainedBone++;
  }
  return {angle,lostBone,lostSoft,gainedBone,baselineOutsideBone};
 });
 const silhouette=rough(next.positions.subarray(raw.positions.length));
 assert.ok(results.some(r=>r.lostBone>0||r.lostSoft>0),'Reassess transfer if it no longer creates an enclosure regression');
 console.log(JSON.stringify({strength,outwardOnly,rough:silhouette,results}));
 if(strength===.65&&!outwardOnly){
  for(const [view,flexion] of [['AP',0],['Lateral',25]] as const){
   const receptor={width:240,height:300};
   const equipment={beam:'vertical' as const,detectorWidthMm:receptor.width,detectorHeightMm:receptor.height};
   const seat=(m:typeof base)=>supportMeshOnTable(poseRegionalMesh(m,'Knee',view,0,0,0,flexion,hinge.distalLayers,hinge.pivot,hinge.axis,hinge.distalDirection),equipment);
   const a=seat(base),b=seat(next);
   const settings:ElbowSettings={view:'AP',flexion:0,rotation:0,patientX:0,patientY:0,sidCm:110,kVp:63,mAs:4,field:{x:0,y:0,...receptor},detector:{grid:false,seed:2,quantumNoise:false}};
   const dummy:ElbowModel={triangles:[],medial:[0,0,0],lateral:[1,0,0]};
   const old=projectElbow(dummy,settings,a.pose,receptor),fit=projectElbow(dummy,settings,b.pose,receptor);
   assert.deepEqual(fit.fieldMask,old.fieldMask);
   const changed=fit.lineIntegral.reduce((n,v,i)=>n+Number(Math.abs(v-old.lineIntegral[i])>.01),0);
   assert.ok(changed>100,'This is a shared physical surface change, not a shader effect');
   console.log(JSON.stringify({view,flexion,tableLift:[a.correctionMm,b.correctionMm],changedPrimaryCells:changed}));
  }
 }
}
