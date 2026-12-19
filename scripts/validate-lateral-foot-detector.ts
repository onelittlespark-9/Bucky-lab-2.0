import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {regionalScatterModel} from '../src/core/detector-physics';
import {decodeRegionalMesh,poseRegionalMesh,withRegionalEnvelope} from '../src/core/regional-mesh';
import {seatFootOnTable} from '../src/core/mesh-table-support';
import {projectElbow,type ElbowSettings,type ElbowModel} from '../src/core/mesh-elbow';
const root='public/anatomy/regional/foot',width=240,height=300;
const registration=JSON.parse(readFileSync(root+'.json','utf8'));
assert.equal(registration.region,'Foot');
const mesh=withRegionalEnvelope({...decodeRegionalMesh(Uint8Array.from(readFileSync(root+'.bin')).buffer),registration});
const geometry={beam:'vertical' as const,detectorWidthMm:width,detectorHeightMm:height};
const empty:ElbowModel={triangles:[],medial:[0,0,0],lateral:[0,0,0]};
const pose=seatFootOnTable(poseRegionalMesh(mesh,'Foot','Lateral',0,0,0),geometry).pose;
const settings:ElbowSettings={view:'AP',rotation:0,flexion:0,patientX:0,patientY:0,kVp:57,mAs:2,sidCm:110,tubeAngleDeg:0,field:{x:10,y:20,width:220,height:260},detector:{grid:false,seed:1,scatterStrength:.08,quantumNoise:false}};
const model=regionalScatterModel('Foot','Lateral',registration.sourceKind);
assert.equal(model,'transmitted-single-scatter');
for(const view of ['DP','Oblique'])assert.equal(regionalScatterModel('Foot',view,registration.sourceKind),undefined);
assert.equal(regionalScatterModel('Foot','Lateral','registered-regional-density'),undefined);
const render=(scatterModel:typeof model|undefined,o=settings)=>projectElbow(empty,{...o,detector:{...o.detector!,scatterModel}},pose,{width,height});
const old=render(undefined),next=render(model);
for(const key of ['lineIntegral','detectorSignal','fieldMask','surface'] as const)assert.deepEqual(old[key],next[key]);
assert.deepEqual(old.detectorResponse!.primary,next.detectorResponse!.primary);

const oldTransfer:number[]=[],newTransfer:number[]=[],oldGray:number[]=[],newGray:number[]=[];
// Dense adjacent paths selected solely from the unchanged primary image.
// This is detector structure transfer, not a clinical landmark or width.
for(let y=0;y<height;y++)for(let x=0;x<width-1;x++){
 const i=y*width+x,j=i+1;
 if(!old.fieldMask[i]||!old.fieldMask[j])continue;
 const lo=Math.min(old.lineIntegral[i],old.lineIntegral[j]),d=Math.abs(old.lineIntegral[i]-old.lineIntegral[j]);
 if(lo<3||d<.1||d>1)continue;
 for(const [r,transfer,gray] of [[old,oldTransfer,oldGray],[next,newTransfer,newGray]] as const){
  const line=r.detectorResponse!.expectedLine;
  transfer.push(Math.abs(line[i]-line[j])/d);
  gray.push(Math.abs(r.radiograph[i*4]-r.radiograph[j*4]));
 }
}
const median=(v:number[])=>v.sort((a,b)=>a-b)[Math.floor(v.length/2)];
assert.ok(oldTransfer.length>1900);
assert.ok(median(oldTransfer)<.35&&median(newTransfer)>.65);
assert.ok(median(newGray)>=median(oldGray)*1.5);
const crop=render(model,{...settings,field:{x:36,y:40,width:145,height:225}});
for(let i=0;i<crop.fieldMask.length;i++){
 if(crop.fieldMask[i]){
  assert.equal(crop.lineIntegral[i],next.lineIntegral[i]);
  assert.equal(crop.detectorResponse!.primary[i],next.detectorResponse!.primary[i]);
 }else{
  assert.equal(crop.detectorResponse!.scatter[i],0);
  assert.equal(crop.radiograph[i*4],8);
 }
}
const noise=(mAs:number)=>{
 const r=render(model,{...settings,mAs,detector:{...settings.detector!,quantumNoise:true}});
 let sum=0,n=0;
 for(let i=0;i<r.fieldMask.length;i++)if(r.fieldMask[i]&&r.lineIntegral[i]>1&&r.lineIntegral[i]<4){
  sum+=(r.detectorResponse!.expectedLine[i]-r.displayLine[i])**2;n++;
 }
 return Math.sqrt(sum/n);
};
assert.ok(noise(1)>noise(6)*1.7);
console.log({pairs:oldTransfer.length,transfer:[median(oldTransfer),median(newTransfer)],gray:[median(oldGray),median(newGray)],noise:[noise(1),noise(6)]});
