import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadAbdomenDensity,projectAbdomenDensity} from '../src/core/abdomen-density';
import {regionalScatterModel} from '../src/core/detector-physics';
import {densitySourcePoint} from '../src/core/density-source-frame';
import {poseRegionalMesh} from '../src/core/regional-mesh';
import {supportUprightCervicalLateral} from '../src/core/rigid-spine-support';
import {receptorPoint} from '../src/core/room-surface-projection';
import {smoothLateralCervicalDisplay} from '../src/core/cervical-detector-display';
import {processRegionalImage} from '../src/core/regional-image';
import type {ElbowSettings} from '../src/core/mesh-elbow';

const region='Cervical spine',projection='Lateral erect',kind='registered-regional-density';
const model=regionalScatterModel(region,projection,kind);
assert.equal(model,'transmitted-single-scatter');
for(const [view,source] of [['AP',kind],['Odontoid open mouth',kind],['Lateral',kind],[projection,'atlas'],[projection,undefined]])
 assert.equal(regionalScatterModel(region,view,source),undefined);
const originalFetch=globalThis.fetch;
globalThis.fetch=async url=>new Response(new Uint8Array(readFileSync('public'+String(url))));
const w=240,h=300,geometry={detectorWidthMm:w,detectorHeightMm:h,beam:'horizontal' as const};
const spread=(v:number[])=>{v.sort((a,b)=>a-b);return v[Math.floor(v.length*.9)]-v[Math.floor(v.length*.1)];};
try{
 const mesh=await loadAbdomenDensity(region);
 const {pose,correctionMm}=supportUprightCervicalLateral(poseRegionalMesh(mesh,region,projection,0,0,0),geometry);
 assert.equal(correctionMm.toFixed(3),'105.500');
 assert.ok(pose.densityRoomSkin&&pose.densityRoomContext&&pose.abdomenPose);
 const posed=pose.abdomenPose;
 const meta=JSON.parse(readFileSync('public/anatomy/registered-cervical-spine/source.json','utf8'));
 const cfg:ElbowSettings={view:'AP',kVp:70,mAs:12.5,sidCm:180,tubeAngleDeg:0,rotation:0,flexion:0,patientX:0,patientY:0,field:{x:10,y:15,width:220,height:270}};
 type Case=Partial<ElbowSettings>&{grid?:boolean;noise?:boolean};
 const image=(scatter:typeof model|undefined,{grid=false,noise=false,...edits}:Case={})=>
  projectAbdomenDensity(posed,{...cfg,...edits,detector:{grid,seed:1,scatterStrength:.08,scatterModel:scatter,quantumNoise:noise}},w,h);
 const compare=(c:Case={})=>{
  const a=image(undefined,c),b=image(model,c);
  for(const k of ['lineIntegral','detectorSignal','fieldMask'] as const)assert.deepEqual(a[k],b[k]);
  assert.deepEqual(a.detectorResponse!.primary,b.detectorResponse!.primary);
  for(let i=0;i<b.fieldMask.length;i++)if(!b.fieldMask[i])assert.equal(b.detectorResponse!.scatter[i],0);
  return [a,b] as const;
 };
 const [a,b]=compare();
 const obs=[];
 for(const name of ['C1','C2','C3','C4','C5','C6','C7']){
  const v=meta.landmarks['vertebrae_'+name];
  assert.ok(v);
  const [x,y,z]=densitySourcePoint((v.x0+v.x1)/2,(v.y0+v.y1)/2,(v.z0+v.z1)/2-meta.sourceBounds.z0,posed.density.spacingMm,posed.density.centre);
  const sidMm=1800;
  const [u,d]=receptorPoint([x*posed.cos-z*posed.sin+posed.x,y+posed.y,x*posed.sin+z*posed.cos+posed.z],
   {...geometry,sidMm,sourceDistanceMm:sidMm,tubeAngleDeg:0,field:cfg.field});
  const col=Math.round(w/2+u),row=Math.round(h/2-d),indices=[];
  for(let r=row-8;r<=row+8;r++)for(let c=col-10;c<=col+10;c++){const i=r*w+c;assert.equal(b.fieldMask[i],1);indices.push(i);}
  const exp=(q:typeof a)=>spread(indices.map(i=>q.detectorResponse!.expectedLine[i]));
  const disp=(q:typeof a)=>spread(indices.map(i=>q.radiograph[i*4]));
  assert.ok(exp(a)<.02&&exp(b)>.4,name+' must retain measured local detector variation');
  assert.ok(disp(b)-disp(a)>=6,name+' retained content must appear in the resulting render');
  obs.push([name,col,row,+exp(a).toFixed(3),+exp(b).toFixed(3),disp(a),disp(b)]);
 }
 console.log('C1–C7 level-centred detector ROI contrasts (expected line and grayscale):',JSON.stringify(obs));
 const [,gridded]=compare({grid:true}),[,higher]=compare({kVp:82});
 const [,narrow]=compare({field:{x:55,y:35,width:132,height:206}});
 const mid=150*w+120;
 assert.ok(higher.lineIntegral[mid]<b.lineIntegral[mid],'kVp still changes native attenuation');
 assert.ok(gridded.detectorResponse!.primary[mid]<b.detectorResponse!.primary[mid]);
 assert.ok(gridded.detectorResponse!.scatter[mid]<b.detectorResponse!.scatter[mid]);
 assert.ok(narrow.detectorResponse!.scatter[mid]<b.detectorResponse!.scatter[mid]);
 for(let i=0;i<narrow.fieldMask.length;i++)if(narrow.fieldMask[i])assert.equal(narrow.lineIntegral[i],b.lineIntegral[i]);
 const noise=(mAs:number)=>{
  const result=image(model,{mAs,noise:true}),v=[];
  for(let j=80;j<200;j++)for(let i=65;i<175;i++){
   const k=j*w+i,R=result.detectorResponse!;
   if(b.detectorResponse!.primary[k]>40&&b.lineIntegral[k]>.5&&result.fieldMask[k])v.push(Math.abs(R.displayLine[k]-R.expectedLine[k]));
  }
  assert.ok(v.length>500);
  return v.sort((a,b)=>a-b)[Math.floor(v.length*.5)];
 };
 const raw=image(model,{noise:true}),R=raw.detectorResponse!;
 const rawDisplay=processRegionalImage(region,raw.displayLine,raw.lineIntegral,raw.fieldMask,w,h,R.expectedLine);
 const direct=R.measured.slice(),signal=R.displayLine.slice();
 const incident=Math.max(1,14000*cfg.mAs/3*Math.pow(.7,1.5));
 const filtered=smoothLateralCervicalDisplay(R,raw.lineIntegral,raw.fieldMask,w,h,incident);
 assert.deepEqual(R.measured,direct);assert.deepEqual(R.displayLine,signal);
 let oldResidual=0,newResidual=0,m=0,strong=0;
 for(let i=0;i<w*h;i++){
  if(!raw.fieldMask[i]||raw.lineIntegral[i]<.45||R.primary[i]+R.scatter[i]>=72){
   assert.equal(filtered[i],raw.displayLine[i]);
   continue;
  }
  if(R.primary[i]+R.scatter[i]<15)strong++;
  oldResidual+=Math.abs(rawDisplay[i*4]-b.radiograph[i*4]);
  newResidual+=Math.abs(raw.radiograph[i*4]-b.radiograph[i*4]);
  m++;
 }
 assert.ok(m>10000&&strong>500&&newResidual<oldResidual*.75,'Denoised actual exposure must be closer to stable expected structure');
 assert.deepEqual(raw.radiograph,processRegionalImage(region,filtered,raw.lineIntegral,raw.fieldMask,w,h,R.expectedLine));
 console.log('Display-only low-count grayscale residual',oldResidual/m,'→',newResidual/m,'on',m,'pixels');
 const low=noise(5),normal=noise(12.5);
 assert.ok(low>normal*1.25);
 console.log('Exact primary/field; kVp, grid, tighter field, and quantum noise checks passed',{low,normal});
}finally{globalThis.fetch=originalFetch;}
