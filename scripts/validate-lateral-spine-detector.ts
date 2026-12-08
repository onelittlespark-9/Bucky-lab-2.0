import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadAbdomenDensity,projectAbdomenDensity} from '../src/core/abdomen-density';
import {regionalScatterModel} from '../src/core/detector-physics';
import {poseRegionalMesh} from '../src/core/regional-mesh';
import {supportRigidLateralSpine} from '../src/core/rigid-spine-support';
import type {ElbowSettings} from '../src/core/mesh-elbow';

const fetchOriginal=globalThis.fetch;
globalThis.fetch=async url=>new Response(new Uint8Array(readFileSync('public'+String(url))));
const w=350,h=430;
const dims={detectorWidthMm:w,detectorHeightMm:h,beam:'vertical' as const};
const q=(v:number[],f:number)=>v[Math.floor(v.length*f)]!;
const spread=(v:number[])=>{v.sort((a,b)=>a-b);return q(v,.9)-q(v,.1);};
for(const [region,projection,kind] of [
 ['Lumbar spine','AP','registered-regional-density'],['Thoracic spine','AP','registered-regional-density'],
 ['Cervical spine','Lateral erect','registered-regional-density'],['Lumbar spine','Lateral','atlas'],
 ['Thoracic spine','Lateral',undefined],['Chest','Lateral erect','radregistry-credited-candidate']
])assert.equal(regionalScatterModel(region!,projection,kind),undefined);
try{
 for(const region of ['Lumbar spine','Thoracic spine'] as const){
  const lumbar=region==='Lumbar spine',slug=lumbar?'lumbar-spine':'thoracic-spine';
  const meta=JSON.parse(readFileSync('public/anatomy/registered-'+slug+'/source.json','utf8'));
  const mesh=await loadAbdomenDensity(region);
  assert.ok(mesh.densityRoomSkin&&mesh.densityRoomContext);
  const route=regionalScatterModel(region,'Lateral',mesh.registration?.sourceKind);
  assert.equal(route,'transmitted-single-scatter');
  const p=supportRigidLateralSpine(poseRegionalMesh(mesh,region,'Lateral',0,0,0),dims).pose.abdomenPose!;
  const cfg:ElbowSettings={view:'AP',rotation:0,flexion:0,patientX:0,patientY:0,kVp:lumbar?90:81,mAs:40,sidCm:lumbar?150:110,field:{x:55,y:35,width:240,height:360}};
  const get=(model:typeof route|undefined,changes:Partial<ElbowSettings>={},quantumNoise=false)=>
   projectAbdomenDensity(p,{...cfg,...changes,detector:{grid:true,seed:1,scatterStrength:.08,scatterModel:model,quantumNoise}},w,h);
  const a=get(undefined),b=get(route);
  for(const k of ['lineIntegral','detectorSignal','fieldMask'] as const)assert.deepEqual(a[k],b[k]);
  assert.deepEqual(a.detectorResponse!.primary,b.detectorResponse!.primary);
  const measure=(data:Float32Array|Uint8ClampedArray,scale=1)=>{
   const values=[];
   for(let y=95;y<335;y++)for(let x=80;x<260;x++){
    const i=y*w+x;if(b.lineIntegral[i]!>2)values.push(data[i*scale]!);
   }
   return spread(values);
  };
  const trans=measure(b.lineIntegral),prior=measure(a.detectorResponse!.expectedLine),updated=measure(b.detectorResponse!.expectedLine);
  assert.ok(updated>prior*6&&updated>trans*.93&&updated<=trans+.05);
  assert.ok(measure(b.radiograph,4)>measure(a.radiograph,4)+30&&measure(b.radiograph,4)>2*measure(a.radiograph,4));
  // Independently recorded source label extents anchor these sample bands.
  // These small rectangles test signal variation near named levels, not
  // segmentation on the radiograph or a diagnostic disc-space judgement.
  const samples=[];
  const [sx,sy,sz]=p.density.spacingMm,[cx,cy,cz]=p.density.centre,sid=(cfg.sidCm??110)*10;
  for(const label of (lumbar?['L2','L3','L4']:['T5','T6','T7'])){
   const v=meta.landmarks['vertebrae_'+label];
   assert.ok(v,'The level has an independent source bounding box');
   const x=(v.x0+v.x1)/2,y=(v.y0+v.y1)/2,z=(v.z0+v.z1)/2-meta.sourceBounds.z0;
   const factor=sid/(sid-(-(x-cx)*sx*p.sin+(y-cy)*sy*p.cos+p.z));
   const u=Math.round((-(x-cx)*sx*p.cos-(y-cy)*sy*p.sin)*factor+w/2);
   const row=Math.round(h/2-(z-cz)*sz*factor);
   const read=(a:Float32Array)=>{const s=[];for(let i=row-12;i<=row+12;i++)for(let j=u-14;j<=u+14;j++){assert.equal(b.fieldMask[i*w+j],1);s.push(a[i*w+j]!);}return spread(s);};
   const p0=read(a.detectorResponse!.expectedLine),p1=read(b.detectorResponse!.expectedLine);
   assert.ok(p1>p0*2.5&&p1>.12,'Named level must retain local signal variation: '+label);
   samples.push([label,p0,p1]);
  }
  const narrow=get(route,{field:{x:78,y:52,width:194,height:326}});
  for(let i=0;i<narrow.fieldMask.length;i++){
   if(narrow.fieldMask[i])assert.equal(narrow.lineIntegral[i],b.lineIntegral[i]);
   else assert.equal(narrow.detectorResponse!.scatter[i],0);
  }
  const harder=get(route,{kVp:cfg.kVp+12});
  assert.deepEqual(harder.fieldMask,b.fieldMask);
  assert.ok(harder.lineIntegral[214*w+174]!<b.lineIntegral[214*w+174]!,'Higher kVp still changes penetration');
  const noise=(mAs:number)=>{const d=get(route,{mAs},true).detectorResponse!,s=[];for(let y=175;y<260;y++)for(let x=137;x<215;x++){const i=y*w+x;s.push(Math.abs(d.displayLine[i]!-d.expectedLine[i]!));}return q(s.sort((a,b)=>a-b),.5);};
  const lower=noise(10),baseline=noise(40);
  assert.ok(lower>baseline*1.6,'mAs still changes visible quantum noise');
  console.log(region,{trans,prior,updated,display:[measure(a.radiograph,4),measure(b.radiograph,4)],samples,noise:[lower,baseline]});
 }
}finally{globalThis.fetch=fetchOriginal;}
