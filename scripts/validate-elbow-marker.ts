import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decodePackedElbow,poseElbowWithEnvelope,projectElbow,type ElbowSettings} from '../src/core/mesh-elbow';
import {INBOARD_RECEPTOR_MARKER_PLACES,RECEPTOR_MARKER_PLACES,exposedReceptorMarker,MARKER_TRANSMISSION,receptorMarkerOrigin} from '../src/core/receptor-marker';
import {teachingTarget} from '../src/core/manual-exposure';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';
const bytes=readFileSync('public/anatomy/regional/elbow-left.bin');
const model=decodePackedElbow(Uint8Array.from(bytes).buffer);
const w=300,h=240,full={x:20,y:20,width:260,height:200};
const marker='upper-left';
for(const [view,flexion] of [['AP',0],['Lateral',90]] as const){
 const s:ElbowSettings={view,flexion,rotation:0,patientX:0,patientY:0,kVp:57,mAs:3,sidCm:110,field:full,detector:{grid:false,seed:2,quantumNoise:false}};
 const pose=poseElbowWithEnvelope(model,s);
 const run=(settings:ElbowSettings)=>projectElbow(model,settings,pose,{width:w,height:h});
 const a=run(s),b=run({...s,receptorMarker:marker});
 const mask=exposedReceptorMarker(marker,w,h,b.fieldMask)!;
 assert.equal(mask.samples,72);
 assert.equal('markerSamples' in b&&b.markerSamples,72);
 assert.deepEqual(a.lineIntegral,b.lineIntegral,'No change to the patient attenuation or anatomy review');
 assert.deepEqual(a.fieldMask,b.fieldMask);assert.deepEqual(a.surface,b.surface);
 for(let i=0;i<w*h;i++)for(const key of ['primary','scatter','expectedLine'] as const){
  const old=a.detectorResponse![key][i]!,next=b.detectorResponse![key][i]!;
  if(!mask.mask[i])assert.equal(next,old,'Marker does not change detector values outside its shadow');
  else if(key==='expectedLine')assert.ok(next>old+2);
  else assert.ok(Math.abs(next-old*MARKER_TRANSMISSION)<.00002+old*1e-9);
 }
 const stroke=b.radiograph.filter((g,i)=>i%4===0&&mask.mask[i/4]&&g>175);
 assert.equal(stroke.length,72,'Lead glyph is visible in the acquired radiograph even though it is in air');
 const top=receptorMarkerOrigin(marker,w,h).y;
 for(const [field,count] of [[{x:20,y:top+5,width:260,height:170},57],[{x:65,y:45,width:170,height:150},0],[{x:150,y:120,width:0,height:0},0]] as const){
  const no=run({...s,field}),withMarker=run({...s,field,receptorMarker:marker});
  assert.equal('markerSamples' in withMarker&&withMarker.markerSamples,count);
  if(count===0){
   assert.deepEqual(withMarker.radiograph,no.radiograph);
   assert.deepEqual(withMarker.detectorResponse,no.detectorResponse);
  }
  assert.deepEqual(withMarker.fieldMask,no.fieldMask);
 }
 const moved=poseElbowWithEnvelope(model,{...s,rotation:15,patientX:45,patientY:20});
 const output=projectElbow(model,{...s,receptorMarker:marker},moved,{width:w,height:h});
 assert.equal('markerSamples' in output&&output.markerSamples,72);
 assert.deepEqual(exposedReceptorMarker(marker,w,h,output.fieldMask),mask);
 // The existing teaching window is narrower than the earlier fixture.
 const projection=RADIOGRAPHIC_POSITIONS.find(p=>p.id==='elbow-'+view.toLowerCase())!;
 const field=teachingTarget(projection,pose,w,h,s)!.field,guide=run({...s,field});
 // Fractional guide edges use acquired cell centres (#79), not integer cell corners.
 assert.deepEqual(RECEPTOR_MARKER_PLACES.map(p=>exposedReceptorMarker(p,w,h,guide.fieldMask)?.samples),[60,60,36,36]);
 for(const receptorMarker of INBOARD_RECEPTOR_MARKER_PLACES){
  const reference=exposedReceptorMarker(receptorMarker,w,h,guide.fieldMask)!;
  assert.equal(reference.samples,72);
  const marked=run({...s,field,receptorMarker});
  assert.deepEqual(guide.fieldMask,marked.fieldMask);assert.deepEqual(guide.lineIntegral,marked.lineIntegral);
  assert.equal('markerSamples' in marked&&marked.markerSamples,72);
  assert.ok(reference.mask.every((v,i)=>!v||guide.lineIntegral[i]===0),'Inboard glyph is clear of the actual neutral source anatomy');
  assert.equal(marked.radiograph.filter((g,i)=>i%4===0&&reference.mask[i/4]&&g>175).length,72);
 }
 console.log(view,'exact guide: edge 60/60/36/36, both inboard 72 and clear of neutral tissue');
 console.log(view,'72 full / 57 clipped / 0 outside; marker independent of patient pose, anatomy and jaws');
}
