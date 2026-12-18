import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {abdomenRayPose,densityMesh,projectAbdomenDensity,sampleRegisteredHU,type AbdomenDensity} from '../src/core/abdomen-density';
import {simulateDetector} from '../src/core/detector-physics';
import {poseRegionalMesh} from '../src/core/regional-mesh';
import {processRegionalImage} from '../src/core/regional-image';
import type {ElbowSettings} from '../src/core/mesh-elbow';

const folder=process.argv[2];
assert.ok(folder,'Supply the verified label folder produced by review-abdomen-psoas-masks.py');
const sha=(b:Buffer)=>createHash('sha256').update(b).digest('hex');
const root='public/anatomy/registered-abdomen/';
const meta=JSON.parse(readFileSync(root+'source.json','utf8')),bytes=readFileSync(root+'density.bin');
assert.equal(sha(bytes),'c6fb2ad4ab1d8bc45222bfa8f10013be60b9616391059c20e95b0480c17aaeeb');
const hu=Int16Array.from({length:bytes.length/2},(_,i)=>bytes.readInt16LE(i*2));
const labels=['left','right'].map((side,i)=>{
 const b=readFileSync(folder+'/iliopsoas_'+side+'.bin');
 assert.equal(sha(b),['f624d61701a89f7c040904ce14923406d0839aa017438fa6a23582843920f8d6','bff54e8a9b08c0fac82676df14ea57559b1559bb65e3dedea37b21e020e2d8fd'][i]);
 return b;
});
const d:AbdomenDensity={region:'Abdomen',hu,dimensions:meta.dimensions,spacingMm:meta.spacingMm,centre:meta.centre};
const pose=poseRegionalMesh(densityMesh(d),'Abdomen','AP supine',0,0,0).abdomenPose!;
const w=350,h=430,sid=1100,{dimensions:[nx,ny,nz]}=d;
const settings:ElbowSettings={view:'AP',rotation:0,flexion:0,patientX:0,patientY:0,kVp:73,mAs:25,sidCm:110,
 field:{x:0,y:0,width:w,height:h},detector:{grid:true,seed:1,scatterStrength:.08,quantumNoise:false,scatterModel:'transmitted-single-scatter'}};
const a=projectAbdomenDensity(pose,settings,w,h),expect=a.detectorResponse!.expectedLine;
const noiseFrames=[2,7,17,23,31,53,89,131].map(seed=>{
 const detector=simulateDetector(a.lineIntegral,a.fieldMask,w,h,{...settings.detector!,incidentCounts:14000*25/3*(180/110)**2*(73/100)**1.5,seed,quantumNoise:true});
 return processRegionalImage('Abdomen',detector.displayLine,a.lineIntegral,a.fieldMask,w,h,expect);
});
assert.ok(a.displayLine.every((v,i)=>Math.abs(v-expect[i])<1e-5));
const median=(ns:number[])=>ns.slice().sort((x,y)=>x-y)[Math.floor(ns.length/2)]!;
const nfmt=(x:number)=>Number(x.toFixed(4));
type Path={a0:number;a1:number;bone:number;gas:number};
function paths(step:number){
 const map=new Map<number,Path>();
 for(let row=168;row<=312;row++)for(let col=82;col<=268;col++){
  const {a,b}=abdomenRayPose(pose,col+.5-w/2,h/2-row-.5,sid,0);
  const v=b.map((x,i)=>x-a[i]),len=Math.hypot(sid,col+.5-w/2,h/2-row-.5);
  const n=Math.ceil(len/step),mm=len/n;
  let a0=0,a1=0,bone=0,gas=0,containedGas=0,entered=false;
  for(let i=0;i<n;i++){
   const t=(i+.5)/n,x=a[0]+v[0]*t,y=a[1]+v[1]*t,z=a[2]+v[2]*t;
   if(x<-.5||y<-.5||z<-.5||x>=nx-.5||y>=ny-.5||z>=nz-.5)continue;
   const j=(Math.round(z)*ny+Math.round(y))*nx+Math.round(x);
   a0+=labels[0][j];a1+=labels[1][j];
   const density=sampleRegisteredHU(hu,nx,ny,nz,x,y,z);
   if(density>250)bone++;
   if(density>-350){gas=containedGas;entered=true;}
   else if(entered&&density<-500)containedGas++;
  }
  map.set(row*w+col,{a0:a0*mm,a1:a1*mm,bone:bone*mm,gas:gas*mm});
 }
 return map;
}
function measured(map:Map<number,Path>,side:0|1,distance:number){
 const k=side===0?'a0':'a1',direction=side===0?1:-1,margins=[];
 for(let row=170;row<=310;row++){
  const start=side===0?175:174,stop=side===0?260:89;
  let edge=-1;
  for(let col=start;col!==stop+direction;col+=direction)if(map.get(row*w+col)![k]>=2)edge=col;
  if(edge<0)continue;
  const i=row*w+edge-distance*direction,j=row*w+edge+distance*direction,inside=map.get(i)!,outside=map.get(j)!;
  if(inside[k]<5||outside[k]>1)continue;
  margins.push({row,edge,depth:inside[k],bone:Math.max(inside.bone,outside.bone),gas:Math.max(inside.gas,outside.gas),
   primary:a.lineIntegral[i]-a.lineIntegral[j],detector:expect[i]-expect[j],gray:a.radiograph[4*i]-a.radiograph[4*j],
   noise:noiseFrames.map(r=>r[i*4]-r[j*4])});
 }
 return margins;
}
const metrics=[];
for(const step of [2,1]) {
 const map=paths(step);
 for(const side of [0,1] as const)for(const shift of [3,5]){
  const pairs=measured(map,side,shift);
  for(const [label,p] of [['all',pairs],['low overlap',pairs.filter(q=>q.bone<3&&q.gas<5)]] as const){
   assert.ok(p.length>=10,'Keep a reproducible multi-row evidence set');
   const field=(f:(typeof p)[number],key:'primary'|'detector'|'gray')=>f[key];
   const summary=(key:'primary'|'detector'|'gray')=>{
    const v=p.map(q=>field(q,key));
    return [nfmt(median(v)),nfmt(median(v.map(Math.abs))),v.filter(x=>x>0).length,v.filter(x=>x<0).length];
   };
   metrics.push({step,side,shift,label,n:p.length,depth:nfmt(median(p.map(q=>q.depth))),
    primary:summary('primary'),detector:summary('detector'),gray:summary('gray'),
    primaryDetectorSame:p.filter(q=>Math.sign(q.primary)===Math.sign(q.detector)).length,
    detectorGraySame:p.filter(q=>Math.sign(q.detector)===Math.sign(q.gray)).length,
    noiseMedianGrayError:median(p.flatMap(q=>q.noise.map(v=>Math.abs(v-q.gray))))});
  }
 }
}
// Falsifiable on both sample steps and pair spacings: the weak side
// must already differ at the primary stage, not just in grey codes.
for(const step of [1,2])for(const shift of [3,5])for(const label of ['all','low overlap']){
 const at=(side:number)=>metrics.find(q=>q.step===step&&q.side===side&&q.shift===shift&&q.label===label)!;
 const left=at(0),right=at(1);
 assert.ok(left.primary[0]>.20&&right.primary[0]<.07);
 assert.ok(left.detector[0]>.85*left.primary[0]&&right.detector[0]>=right.primary[0]);
 assert.ok(left.gray[0]>=10&&right.gray[0]<=4);
 assert.ok(right.gray[0]<=right.noiseMedianGrayError, 'Weak median grey step is at or below this noise witness');
}
console.log(JSON.stringify(metrics,null,2));
if(process.env.PSOAS_OFFLINE_RAW)writeFileSync(process.env.PSOAS_OFFLINE_RAW,a.radiograph);
