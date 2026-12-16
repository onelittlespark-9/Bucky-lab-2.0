import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {densityMesh,projectAbdomenDensity,type AbdomenDensity,type AbdomenPose} from '../src/core/abdomen-density';
import {chestSpectrum} from '../src/core/chest-physics';
import type {ElbowSettings} from '../src/core/mesh-elbow';
import {poseRegionalMesh} from '../src/core/regional-mesh';

const setting:ElbowSettings={view:'AP',rotation:0,flexion:0,patientX:0,patientY:0,kVp:73,mAs:25,sidCm:110,field:{x:0,y:0,width:1,height:1}};
const mixture:AbdomenDensity={region:'Abdomen',hu:Int16Array.from({length:20*20*2},(_,i)=>i%2?-1000:1000),dimensions:[2,20,20],spacingMm:[3,3,3],centre:[.5,9.5,9.5]};
const phantom:AbdomenPose={density:mixture,cos:1,sin:0,x:0,y:0,z:40};
const spectrum=chestSpectrum(setting.kVp);
const exact=(exponent:(e:typeof spectrum[number])=>number)=>-Math.log(spectrum.reduce((n,e)=>n+e.weight*Math.exp(-exponent(e)),0));
const get=(p:AbdomenPose)=>projectAbdomenDensity(p,setting,1,1).lineIntegral[0];
const rule=1e-5;
assert.ok(Math.abs(get(phantom)-exact(e=>30*(e.soft*1.1+.9*Math.max(0,e.cortex-e.soft))))<rule,'The midpoint is half air and half mineral-bearing tissue, not water');
const solid=(hu:number)=>get({...phantom,density:{...mixture,hu:new Int16Array(mixture.hu.length).fill(hu)}});
assert.ok(Math.abs(solid(0)-exact(e=>60*e.soft))<rule,'Same homogeneous water transmission');
assert.equal(solid(-1000),0,'Same air baseline');
const legacy=(p:AbdomenPose)=>({...p,density:{...p.density,region:undefined}});
assert.ok(Math.abs(get(legacy(phantom))-exact(e=>60*e.soft))<rule,'The predecessor incorrectly classifies the mixed sample as water');
console.log({phantomLegacy:get(legacy(phantom)),phantomMixture:get(phantom)});

const root='public/anatomy/registered-abdomen';
const meta=JSON.parse(readFileSync(root+'/source.json','utf8'));
const bytes=readFileSync(root+'/density.bin');
assert.equal(createHash('sha256').update(bytes).digest('hex'),meta.sha256);
const density=densityMesh({region:'Abdomen',hu:Int16Array.from({length:bytes.length/2},(_,i)=>bytes.readInt16LE(i*2)),dimensions:meta.dimensions,spacingMm:meta.spacingMm,centre:meta.centre});
const w=350,h=430,cfg:ElbowSettings={...setting,field:{x:35,y:0,width:280,height:430},detector:{grid:true,seed:1,scatterStrength:.08,quantumNoise:false,scatterModel:'transmitted-single-scatter'}};
for(const [rot,x,y,angle] of [[0,0,0,0],[12,15,-18,7]]){
 const pose=poseRegionalMesh(density,'Abdomen','AP supine',rot,x,y).abdomenPose!;
 const run=(p:AbdomenPose,s:ElbowSettings)=>projectAbdomenDensity(p,s,w,h);
 const tech={...cfg,tubeAngleDeg:angle};
 const start=performance.now(),before=run(legacy(pose),tech),t1=performance.now(),after=run(pose,tech),t2=performance.now();
 assert.deepEqual(before.fieldMask,after.fieldMask);
 const delta=after.lineIntegral.map((a,i)=>Math.abs(a-before.lineIntegral[i]));
 const changed=delta.filter(a=>a>.01).length,peak=delta.reduce((a,b)=>Math.max(a,b),0);
 const visual=after.radiograph.filter((a,i)=>i%4===0&&Math.abs(a-before.radiograph[i])>=2).length;
 assert.ok(changed>1000&&peak<1&&visual>100);
 assert.ok(after.lineIntegral.every(Number.isFinite));
 const cropped=run(pose,{...tech,field:{x:62,y:37,width:225,height:339}});
 for(let i=0;i<cropped.fieldMask.length;i++){
  if(cropped.fieldMask[i])assert.equal(cropped.lineIntegral[i],after.lineIntegral[i]);
  else assert.equal(cropped.lineIntegral[i],0);
 }
 console.log({rot,changed,peak,visual,legacyMs:t1-start,mixingMs:t2-t1});
}
