import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {loadRegisteredChestCandidate,poseRegionalMesh} from '../src/core/regional-mesh';
import {projectElbow,type ElbowSettings,type ElbowModel} from '../src/core/mesh-elbow';
import {orientRadiograph,chestDisplayOrientation} from '../src/core/radiograph-orientation';
import {regionalScatterModel} from '../src/core/detector-physics';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';

const dir='public/anatomy/radregistry-chest',source=await readFile(dir+'/chest.json','utf8');
const mesh=await loadRegisteredChestCandidate(new File([new Uint8Array(gunzipSync(await readFile(dir+'/chest.meshpack.bin')))],'chest.bin'),new File([source],'chest.json'));
const no:ElbowModel={triangles:[],medial:[0,0,0],lateral:[0,0,0]};
const width=350,height=430;
function mean(image:Uint8ClampedArray,x:number,y:number){
 let sum=0;
 for(let j=y-4;j<=y+4;j++)for(let i=x-4;i<=x+4;i++)sum+=image[(j*width+i)*4];
 return sum/81;
}
for(const id of ['chest-pa-erect','chest-ap']){
 const {projection,exposure:e}=RADIOGRAPHIC_POSITIONS.find(p=>p.id===id)!;
 const kind=mesh.registration!.sourceKind;
 for(const control of ['Lateral erect','Oblique'])assert.equal(regionalScatterModel('Chest',control,kind),undefined);
 for(const control of [undefined,'registered-ct-candidate','registered-regional-density'])assert.equal(regionalScatterModel('Chest',projection,control),undefined);
 const scatterModel=regionalScatterModel('Chest',projection,kind);
 assert.equal(scatterModel,'transmitted-single-scatter');
 assert.equal(regionalScatterModel('Facial bones','Occipito-mental'),scatterModel);
 assert.equal(regionalScatterModel('Shoulder','AP',kind),undefined);
 for(const crop of [false,true]){
  const rotation=crop?8:0,y=crop?22:0,x=crop?-15:0;
  const p=poseRegionalMesh(mesh,'Chest',projection,rotation,x,y);
  const f:ElbowSettings={view:'AP',rotation,flexion:0,patientX:x,patientY:y,kVp:e.kVp,mAs:e.mAs,sidCm:e.sidCm,
   field:crop?{x:35,y:22,width:275,height:302}:{x:0,y:0,width,height},detector:{grid:!!e.grid,seed:1,scatterStrength:.08}};
  const render=(model:NonNullable<ElbowSettings['detector']>['scatterModel']):ReturnType<typeof projectElbow>=>projectElbow(no,{...f,detector:{...f.detector!,scatterModel:model}},p,{width,height});
  const old:ReturnType<typeof projectElbow>=render(undefined);
  const image:ReturnType<typeof projectElbow>=render(scatterModel);
  assert.deepEqual(image.lineIntegral,old.lineIntegral,'The scatter change must not modify any true attenuation ray');
  assert.deepEqual(image.detectorSignal,old.detectorSignal);
  assert.deepEqual(image.detectorResponse!.primary,old.detectorResponse!.primary);
  assert.deepEqual(image.fieldMask,old.fieldMask);
  assert.notDeepEqual(image.detectorResponse!.scatter,old.detectorResponse!.scatter);
  for(let i=0;i<image.fieldMask.length;i++)if(!image.fieldMask[i]){
   assert.equal(image.radiograph[i*4],8);assert.equal(image.detectorResponse!.scatter[i],0);
  }
  if(crop)continue;
  const flip=!!chestDisplayOrientation(p,projection)?.flip;
  const [a,b]=[old,image].map(r=>orientRadiograph(r.radiograph,width,height,flip));
  const sep=(rgb:Uint8ClampedArray)=>{
   const mid=mean(rgb,182,204)-mean(rgb,106,175);
   const base=mean(rgb,289,313)-mean(rgb,289,265);
   return [mid,base];
  };
  const prev=sep(a),next=sep(b);
  assert.ok(next.every((value,i)=>value>prev[i]+20),'Dense central and basal boundaries should separate better on the registered example');
  assert.ok(next.every(v=>v>45));
  assert.ok(b.filter((v,i)=>i%4===0&&v===245).length<100,'Retain highlight headroom');
  const noBranches={...p,materialWeights:p.materialWeights!.map((weight,i)=>/^pulmonary_segmental_/.test(p.chestLayerNames![i])?0:weight)};
  const branchSignal:{sourcePixels:number;displayed:number;meanContrast:number}[]=[undefined,scatterModel].map(model=>{
   const opts={...f,detector:{...f.detector!,scatterModel:model,quantumNoise:false}};
   const withBranches=projectElbow(no,opts,p,{width,height});
   const withoutBranches=projectElbow(no,opts,noBranches,{width,height});
   let sourcePixels=0,displayed=0,contrast=0;
   for(let i=0;i<withBranches.lineIntegral.length;i++){
    if(withBranches.lineIntegral[i]-withoutBranches.lineIntegral[i]<=.02)continue;
    sourcePixels++;
    const delta=withBranches.radiograph[i*4]-withoutBranches.radiograph[i*4];
    if(delta>=2)displayed++;
    contrast+=delta;
   }
   assert.ok(sourcePixels>1000);
   return {sourcePixels,displayed,meanContrast:contrast/sourcePixels};
  });
  assert.equal(branchSignal[0].sourcePixels,branchSignal[1].sourcePixels);
  assert.ok(branchSignal[1].displayed>branchSignal[0].displayed);
  assert.ok(branchSignal[1].meanContrast>branchSignal[0].meanContrast);
  console.log(id,{midChest:prev[0].toFixed(1)+' → '+next[0].toFixed(1),diaphragmatic:prev[1].toFixed(1)+' → '+next[1].toFixed(1),branchSignal});
 }
}
