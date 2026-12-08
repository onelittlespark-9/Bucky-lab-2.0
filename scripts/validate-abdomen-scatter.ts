import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {densityMesh,projectAbdomenDensity} from '../src/core/abdomen-density';
import {regionalScatterModel} from '../src/core/detector-physics';
import type {ElbowSettings} from '../src/core/mesh-elbow';
import {poseRegionalMesh} from '../src/core/regional-mesh';

const model=regionalScatterModel('Abdomen','AP supine','registered-regional-density');
assert.equal(model,'transmitted-single-scatter');
for(const [region,projection,source] of [
 ['Abdomen','AP supine',undefined],['Abdomen','AP supine','registered-regional'],
 ['Abdomen','Lateral','registered-regional-density'],['Pelvis','AP','registered-regional-density'],
 ['Lumbar spine','AP','registered-regional-density'],['Chest','Lateral','radregistry-credited-candidate']
])assert.equal(regionalScatterModel(region!,projection,source),undefined);

const root='public/anatomy/registered-abdomen';
const meta=JSON.parse(readFileSync(root+'/source.json','utf8'));
const bytes=readFileSync(root+'/density.bin');
assert.equal(createHash('sha256').update(bytes).digest('hex'),meta.sha256);
assert.match(meta.source,/s1397/);
const density=densityMesh({region:'Abdomen',hu:Int16Array.from({length:bytes.length/2},(_,i)=>bytes.readInt16LE(i*2)),dimensions:meta.dimensions,spacingMm:meta.spacingMm,centre:meta.centre});
const pose=poseRegionalMesh(density,'Abdomen','AP supine',0,0,0).abdomenPose!;
const w=350,h=430;
const cfg:ElbowSettings={view:'AP',rotation:0,flexion:0,patientX:0,patientY:0,kVp:73,mAs:25,sidCm:110,
 field:{x:35,y:0,width:280,height:430},detector:{grid:true,seed:1,scatterStrength:.08,quantumNoise:false}};
const compare=(s:ElbowSettings)=>[undefined,model].map(scatterModel=>projectAbdomenDensity(pose,{...s,detector:{...s.detector!,scatterModel}},w,h));
const [legacy,candidate]=compare(cfg);
assert.ok(legacy&&candidate);
for(const key of ['lineIntegral','fieldMask','detectorSignal'] as const)assert.deepEqual(candidate[key],legacy[key],key+' must not change');
assert.deepEqual(candidate.detectorResponse!.primary,legacy.detectorResponse!.primary);
const median=(values:number[])=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)]!;
const roi=(a:Float32Array,x0:number,y0:number,x1:number,y1:number)=> {
 const values=[];for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)values.push(a[y*w+x]!);
 return median(values);
};
// Fixed detector samples for the demonstrated matched pose. Central bony
// column and lower-attenuation lateral abdominal window, not organ labels.
const rois=(a:Float32Array)=>roi(a,159,90,182,325)-roi(a,192,110,246,315);
const primarySeparation=rois(candidate.lineIntegral);
const legacySeparation=rois(legacy.detectorResponse!.expectedLine);
const correctedSeparation=rois(candidate.detectorResponse!.expectedLine);
assert.ok(primarySeparation>1);
assert.ok(legacySeparation<.1);
assert.ok(correctedSeparation>.8*primarySeparation&&correctedSeparation<=primarySeparation+.1);
const gray=(a:typeof candidate)=>Float32Array.from({length:w*h},(_,i)=>a.radiograph[4*i]!);
const legacyGray=rois(gray(legacy)),correctedGray=rois(gray(candidate));
assert.ok(correctedGray>legacyGray+40);
const cropped=projectAbdomenDensity(pose,{...cfg,field:{x:65,y:30,width:220,height:360},detector:{...cfg.detector!,scatterModel:model}},w,h);
for(let i=0;i<cropped.fieldMask.length;i++){
 if(cropped.fieldMask[i]){assert.equal(cropped.lineIntegral[i],candidate.lineIntegral[i]);assert.equal(cropped.detectorResponse!.primary[i],candidate.detectorResponse!.primary[i]);}
 else assert.equal(cropped.detectorResponse!.scatter[i],0);
}
const noise=(mAs:number)=>{
 const a=projectAbdomenDensity(pose,{...cfg,mAs,detector:{...cfg.detector!,scatterModel:model,quantumNoise:true}},w,h).detectorResponse!;
 const samples=[];
 for(let y=150;y<300;y++)for(let x=105;x<245;x++){const i=y*w+x;samples.push(Math.abs(a.displayLine[i]!-a.expectedLine[i]!));}
 return median(samples);
};
const lowNoise=noise(6.3),normalNoise=noise(25);
assert.ok(lowNoise>normalNoise*1.75,'mAs must still affect visible quantum noise');
console.log({primarySeparation,legacySeparation,correctedSeparation,legacyGray,correctedGray,lowNoise,normalNoise});
