// Local evidence only. The acquired reference is not a projector input.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {processRegionalImage} from '../src/core/regional-image';
import {decodeRegionalMesh,poseRegionalMesh,type RegionalRegistration} from '../src/core/regional-mesh';
import {auditPelvisPaths} from './pelvis-path-review';
import {exposeReview,receptor,reviewSettings} from './pelvis-review/exposure';
import {supportSharedPelvis} from './pelvis-review/support';

const input=process.argv[2]??'scripts/pelvis-review/data',out=process.argv[3]??'/tmp/pelvis-detector';
const configuration=JSON.parse(await readFile(join(input,'candidate.json'),'utf8')) as {
 method:string;qualified:boolean;sha256:string;registration:RegionalRegistration;
 trialSummaries:{angle:number;x:number;y:number;imageSha256:string}[];
};
const sha=(data:Uint8Array|Uint8ClampedArray)=>createHash('sha256').update(data).digest('hex');
const bytes=await readFile(join(input,'candidate.bin'));
assert.equal(configuration.qualified,false);
assert.equal(configuration.method,'native-contours');
assert.equal(sha(bytes),configuration.sha256);
assert.deepEqual(configuration.registration.bones,['spine_lumbar','pelvis','femur_l','femur_r']);
const mesh={...decodeRegionalMesh(Uint8Array.from(bytes).buffer),registration:configuration.registration};
const {width:w,height:h}=receptor;
await mkdir(out,{recursive:true});
const pgm=(name:string,sample:(i:number)=>number)=>{
 const pixels=Uint8Array.from({length:w*h},(_,i)=>Math.round(Math.min(255,Math.max(0,sample(i)))));
 return writeFile(join(out,name+'.pgm'),Buffer.concat([Buffer.from('P5\n'+w+' '+h+'\n255\n'),pixels]));
};
const summary=[];
let landmarks:unknown;
type Point=readonly [number,number];
function meanPatch(image:ArrayLike<number>,[x,y]:Point,channels=1){
 // Fixed 5x5 detector samples, no search for maximum separation.
 let sum=0;
 for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)sum+=image[((y+dy)*w+x+dx)*channels];
 return sum/25;
}
const targets=[
 {name:'Right upper sacral opening',layer:1, structure:[211,167],opening:[198,168]},
 {name:'Left upper sacral opening',layer:1, structure:[217,167],opening:[230,168]},
 {name:'Right obturator foramen',layer:1, structure:[153,253],opening:[174,253]},
 {name:'Left obturator foramen',layer:1, structure:[278,253],opening:[259,253]},
 {name:'Right proximal femoral silhouette',layer:3, structure:[100,290],opening:[117,290]},
 {name:'Left proximal femoral silhouette',layer:2, structure:[330,290],opening:[313,290]},
] as const;

for(const trial of configuration.trialSummaries){
 const {angle,x,y}=trial;
 const {pose}=supportSharedPelvis(poseRegionalMesh(mesh,'Pelvis','AP',angle,x,y));
 const baselineSettings=reviewSettings(angle,x,y),baseline=exposeReview(pose,baselineSettings);
 const candidate=exposeReview(pose,reviewSettings(angle,x,y,'transmitted'));
 assert.equal(sha(baseline.radiograph),trial.imageSha256,'Matched baseline must retain the validated image');
 assert.deepEqual(baseline.lineIntegral,candidate.lineIntegral);
 assert.deepEqual(baseline.fieldMask,candidate.fieldMask);
 assert.deepEqual(baseline.detectorResponse!.primary,candidate.detectorResponse!.primary);
 assert.notDeepEqual(baseline.radiograph,candidate.radiograph);
 const a=baseline.detectorResponse!,b=candidate.detectorResponse!;
 if(angle===0){
  const audit=auditPelvisPaths(pose,baselineSettings,w,h,undefined,true);
  assert.equal(audit.stats.boneOutsideBodyRays,0);
  const deterministicDisplay=(r:typeof baseline)=>{
   const expected=r.detectorResponse!.expectedLine;
   return processRegionalImage('Pelvis',expected,r.lineIntegral,r.fieldMask,w,h,expected);
  };
  const first=deterministicDisplay(baseline),second=deterministicDisplay(candidate);
  landmarks=targets.map(({name,layer,structure,opening})=>{
   const diff=(image:ArrayLike<number>,channels=1)=>meanPatch(image,structure,channels)-meanPatch(image,opening,channels);
   const bonePathMm=diff(audit.bonePaths![layer]);
   const primaryLogContrast=diff(baseline.lineIntegral);
   const baseCode=diff(first,4),transmittedCode=diff(second,4);
   assert.ok(bonePathMm>6&&primaryLogContrast>.15,name+' must be a resolved source feature');
   assert.ok(baseCode>0&&transmittedCode>Math.max(baseCode+4,baseCode*1.5),name+' expected display separation did not improve');
   return {name,structure,opening,bonePathMm,primaryLogContrast,baseCode,transmittedCode};
  });
  console.table(landmarks as object[]);
  await Promise.all([
   pgm('0-baseline',i=>baseline.radiograph[i*4]),pgm('0-transmitted',i=>candidate.radiograph[i*4]),
   pgm('0-primary',i=>baseline.lineIntegral[i]*30),
   ...audit.bonePaths!.map((map,l)=>pgm('0-path-'+configuration.registration.bones[l],i=>map[i]*6))
  ]);
 }
 summary.push({angle,x,y,baselineSha256:trial.imageSha256,transmittedSha256:sha(candidate.radiograph)});
 if(angle===0){
  const samples=[[216,180],[215,225],[162,246],[267,248],[93,280],[325,280]];
  console.table(samples.map(([x,y])=>{const i=y*w+x;return {x,y,tau:baseline.lineIntegral[i],beforeScatter:a.scatter[i]/a.primary[i],afterScatter:b.scatter[i]/b.primary[i],baseline:baseline.radiograph[i*4],candidate:candidate.radiograph[i*4]};}));
 }
}
await writeFile(join(out,'summary.json'),JSON.stringify({candidateSha256:configuration.sha256,trials:summary,landmarks},null,2)+'\n');
