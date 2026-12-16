import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {regionalScatterModel} from '../src/core/detector-physics';
import {projectElbow,type ElbowModel,type ElbowSettings} from '../src/core/mesh-elbow';
import {decodeRegionalMesh,poseRegionalMesh,withRegionalEnvelope} from '../src/core/regional-mesh';
import {POSITION_FIX_CASES,caseAdjustment,positionFixImage} from '../src/core/position-fix';

const bytes=Uint8Array.from(readFileSync('public/anatomy/regional/ankle.bin'));
const registration=JSON.parse(readFileSync('public/anatomy/regional/ankle.json','utf8'));
assert.equal(registration.region,'Ankle');
assert.deepEqual(registration.bones.slice(0,3),['ta2-1397.l','ta2-1427.l','ta2-1448.l']);
const source=withRegionalEnvelope({...decodeRegionalMesh(bytes.buffer),registration});
const no:ElbowModel={triangles:[],medial:[0,0,0],lateral:[0,0,0]};
const w=180,h=240;
assert.equal(regionalScatterModel('Ankle','Lateral'),undefined);
assert.equal(regionalScatterModel('Foot','AP'),undefined);
assert.equal(regionalScatterModel('Knee','AP'),undefined);
const mean=(a:ArrayLike<number>,x:number,y:number,stride=1)=>{
 let total=0;
 for(let j=y-1;j<=y+1;j++)for(let i=x-1;i<=x+1;i++)total+=a[(j*w+i)*stride]!;
 return total/9;
};
for(const view of ['AP','Mortise']){
 const model=regionalScatterModel('Ankle',view);
 assert.equal(model,'transmitted-single-scatter');
 const pose=poseRegionalMesh(source,'Ankle',view,0,0,0);
 const settings:ElbowSettings={view:'AP',flexion:0,rotation:0,patientX:0,patientY:0,kVp:60,mAs:3,sidCm:110,tubeAngleDeg:0,
  field:{x:10,y:18,width:160,height:204},detector:{grid:false,seed:1,scatterStrength:.08,quantumNoise:false}};
 const render=(options:ElbowSettings,scatterModel?:typeof model)=>projectElbow(no,{...options,detector:{...options.detector!,scatterModel}},pose,{width:w,height:h});
 const a=render(settings),b=render(settings,model);
 for(const key of ['lineIntegral','detectorSignal','fieldMask','surface'] as const)assert.deepEqual(a[key],b[key]);
 assert.deepEqual(a.detectorResponse!.primary,b.detectorResponse!.primary);
 assert.ok(b.lineIntegral.every((_,i)=>b.fieldMask[i]||b.radiograph[i*4]===8&&b.detectorResponse!.scatter[i]===0));
 // Reproducible engineering ROIs on this source at the shown pose. They do
 // not constitute an anatomical joint width, clinical landmark or threshold.
 const joint=(s:ArrayLike<number>,stride=1)=>mean(s,79,104,stride)-mean(s,79,109,stride);
 const dense=(s:ArrayLike<number>,stride=1)=>mean(s,79,130,stride)-mean(s,79,119,stride);
 for(const [label,signal] of [['joint-level dip',joint],['dense-path separation',dense]] as const){
  const primary=signal(b.lineIntegral),prior=signal(a.detectorResponse!.expectedLine),next=signal(b.detectorResponse!.expectedLine);
  const gray0=signal(a.radiograph,4),gray1=signal(b.radiograph,4);
  assert.ok(primary>.6&&next>prior*2.5&&next>primary*.65,label);
  assert.ok(gray1>gray0+2,label+' must survive presentation');
  console.log(view,label,{primary,prior,next,gray0,gray1});
 }
 const cropped=render({...settings,field:{x:23,y:28,width:130,height:170}},model);
 for(let i=0;i<cropped.fieldMask.length;i++){
  if(cropped.fieldMask[i]){
   assert.equal(cropped.lineIntegral[i],b.lineIntegral[i]);
   assert.equal(cropped.detectorResponse!.primary[i],b.detectorResponse!.primary[i]);
  }else assert.equal(cropped.detectorResponse!.scatter[i],0);
 }
 const noise=(mAs:number)=>{
  const r=render({...settings,mAs,detector:{...settings.detector!,quantumNoise:true}},model).detectorResponse!;
  let sum=0;
  for(let y=120;y<160;y++)for(let x=65;x<100;x++){
   const i=y*w+x;sum+=(r.displayLine[i]!-r.expectedLine[i]!)**2;
  }
  return Math.sqrt(sum/1400);
 };
 assert.ok(noise(1)>noise(6)*1.8,'Fewer transmitted photons should remain visibly noisier');
}
const exercise=POSITION_FIX_CASES.find(c=>c.id==='ankle-rotation')!;
const worked=positionFixImage(exercise,source,caseAdjustment(exercise,true));
assert.ok(worked.res.detectorResponse);
const direct=projectElbow(no,{view:'AP',flexion:0,rotation:0,patientX:0,patientY:0,kVp:60,mAs:3,sidCm:110,tubeAngleDeg:0,
 field:{x:22,y:19,width:137,height:202},detector:{grid:false,seed:73,scatterStrength:.08,quantumNoise:false,scatterModel:regionalScatterModel('Ankle','Mortise')}},worked.posed,{width:w,height:h});
assert.deepEqual(direct.radiograph,worked.res.radiograph,'The worked view uses the same detector model as Radiography');
