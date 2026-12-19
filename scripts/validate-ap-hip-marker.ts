import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {poseRegionalMesh,decodeRegionalMesh,withRegionalEnvelope} from '../src/core/regional-mesh';
import {supportApHip} from '../src/core/ap-hip-support';
import {regionalScatterModel} from '../src/core/detector-physics';
import {projectElbow,type ElbowSettings,type ElbowModel} from '../src/core/mesh-elbow';
import {exposedReceptorMarker,MARKER_TRANSMISSION,receptorMarkerOrigin} from '../src/core/receptor-marker';
const w=240,h=300,root='public/anatomy/regional/hip',detector={width:w,height:h};
const registration=JSON.parse(readFileSync(root+'.json','utf8'));
const mesh=withRegionalEnvelope({...decodeRegionalMesh(Uint8Array.from(readFileSync(root+'.bin')).buffer),registration});
const no:ElbowModel={triangles:[],medial:[0,0,0],lateral:[0,0,0]};
const s:ElbowSettings={view:'AP',flexion:0,rotation:0,patientX:0,patientY:0,kVp:73,mAs:25,sidCm:110,tubeAngleDeg:0,field:{x:0,y:0,width:w,height:h},detector:{grid:true,seed:2,scatterStrength:.08,quantumNoise:false,scatterModel:regionalScatterModel('Hip','AP',registration.sourceKind)}};
for(const side of ['Left','Right'] as const){
 const pose=supportApHip(poseRegionalMesh(mesh,'Hip','AP',0,0,0,undefined,undefined,undefined,undefined,undefined,undefined,undefined,side),'hip-ap',{detectorWidthMm:w,detectorHeightMm:h,beam:'vertical'}).pose;
 const run=(settings:ElbowSettings)=>projectElbow(no,settings,pose,detector);
 const bare=run(s), place='upper-right-inboard', top=receptorMarkerOrigin(place,w,h).y;
 for(const letter of ['L','R'] as const){
  const set={receptorMarker:place,receptorMarkerLetter:letter} as const;
  const marked=run({...s,...set}), mask=exposedReceptorMarker(place,w,h,bare.fieldMask,letter)!;
  assert.equal(marked.markerSamples,letter==='L'?72:112);
  assert.equal(marked.markerSamples,mask.samples);
  assert.deepEqual(marked.lineIntegral,bare.lineIntegral);
  assert.deepEqual(marked.fieldMask,bare.fieldMask);
  assert.deepEqual(marked.surface,bare.surface);
  let bright=0;
  for(let i=0;i<w*h;i++){
   for(const key of ['primary','scatter'] as const){
    const a=bare.detectorResponse![key][i],b=marked.detectorResponse![key][i];
    if(mask.mask[i])assert.ok(Math.abs(b-a*MARKER_TRANSMISSION)<.00002+a*1e-9);
    else assert.equal(b,a);
   }
   if(mask.mask[i]&&marked.radiograph[i*4]>175)bright++;
  }
  assert.equal(bright,mask.samples);
  const cut=run({...s,...set,field:{x:0,y:top+5,width:w,height:200}});
  assert.ok(cut.markerSamples>0&&cut.markerSamples<mask.samples);
  const field={x:88,y:118,width:64,height:64};
  const excluded=run({...s,...set,field}),unmarked=run({...s,field});
  assert.equal(excluded.markerSamples,0);
  assert.deepEqual(excluded.radiograph,unmarked.radiograph);
  assert.deepEqual(excluded.detectorResponse,unmarked.detectorResponse);
  console.log(side,letter,mask.samples,cut.markerSamples);
 }
}
