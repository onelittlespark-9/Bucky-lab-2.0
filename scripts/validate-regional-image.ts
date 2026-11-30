import {MESH_REGIONS} from '../src/core/mesh-regions';
import {REGION_PROFILES,processRegionalImage} from '../src/core/regional-image';
import assert from 'node:assert/strict';
const w=8,h=8,mask=new Uint8Array(w*h).fill(1),line=Float32Array.from({length:w*h},(_,i)=>i/8);
mask[0]=0;
for(const region of [...MESH_REGIONS,'Elbow' as const]){
 assert.ok(REGION_PROFILES[region],region);
 const output=processRegionalImage(region,line,line,mask,w,h);
 assert.equal(output.length,w*h*4);
 assert.equal(output[0],8,region+' collimation');
 assert.equal(output[3],255);
 assert.ok(output[60*4]>output[8*4],region+' attenuation ordering');
}
console.log('All 19 regional processing profiles: routing, masking and attenuation contrast passed');
