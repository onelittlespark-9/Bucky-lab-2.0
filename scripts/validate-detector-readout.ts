import assert from 'node:assert/strict';
import {recordedTissueSignal} from '../src/core/detector-readout';
import {simulateDetector} from '../src/core/detector-physics';
import {relativeDetectorFluence} from '../src/core/chest-physics';

const w=5,h=4,line=new Float32Array(w*h).fill(1.7),mask=new Uint8Array(w*h).fill(1);
line[2]=0;line[3]=.01;mask[4]=0;line[4]=2.9;line[5]=2.4;
const setup={grid:false,seed:3,incidentCounts:8000,quantumNoise:false};
const expose=(options=setup,fieldMask=mask,lineIntegral=line)=>{
 const detectorResponse=simulateDetector(lineIntegral,fieldMask,w,h,options);
 return {fieldMask,lineIntegral,detectorResponse};
};
const ungridded=expose(),gridded=expose({...setup,grid:true}),higher=expose({...setup,grid:true,incidentCounts:16000});
const legacy=Array.from(line,(v,i)=>mask[i]?relativeDetectorFluence(v,5,110):0);
assert.deepEqual(ungridded.lineIntegral,gridded.lineIntegral);
assert.deepEqual(ungridded.fieldMask,gridded.fieldMask);
assert.deepEqual(legacy,Array.from(gridded.lineIntegral,(v,i)=>mask[i]?relativeDetectorFluence(v,5,110):0),'The old displayed proxy misses grid and counts changes');
const chosen=[...line.keys()].filter(i=>i!==2&&i!==3&&i!==4);
for(const exposure of [ungridded,gridded,higher]){
 const mean=chosen.reduce((n,i)=>n+exposure.detectorResponse.measured[i],0)/chosen.length;
 assert.deepEqual(recordedTissueSignal(exposure),{samples:17,mean});
}
const a=recordedTissueSignal(ungridded)!.mean!,b=recordedTissueSignal(gridded)!.mean!,c=recordedTissueSignal(higher)!.mean!;
assert.ok(b<a*.75);
assert.ok(Math.abs(c-2*b)<.001);
assert.deepEqual(recordedTissueSignal(expose(setup,mask,new Float32Array(w*h))),{samples:0,mean:null});
assert.deepEqual(recordedTissueSignal(expose(setup,new Uint8Array(w*h))),{samples:0,mean:null});
assert.equal(recordedTissueSignal({...ungridded,detectorResponse:null}),null);
assert.equal(recordedTissueSignal(null),null);
// Do not display pre-saturation counts as if the detector had recorded them.
const clipped=simulateDetector(line,mask,w,h,{...setup,incidentCounts:1e8,fullWellCounts:25000});
assert.deepEqual(recordedTissueSignal({...ungridded,detectorResponse:clipped}),{samples:17,mean:25000});
console.log('Recorded detector mean follows grid/output and saturation, excluding air and unexposed pixels:',a,b,c);
