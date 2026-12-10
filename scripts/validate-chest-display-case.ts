import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {chestDisplayCase} from '../src/core/chest-display-case';
import {orientRadiograph} from '../src/core/radiograph-orientation';
import {loadRegisteredChestCandidate} from '../src/core/regional-mesh';

const dir='public/anatomy/radregistry-chest';
const mesh=await loadRegisteredChestCandidate(
 new File([new Uint8Array(gunzipSync(await readFile(dir+'/chest.meshpack.bin')))],'chest.bin'),
 new File([await readFile(dir+'/chest.json','utf8')],'chest.json'),
);
const result=chestDisplayCase(mesh);
const {width,height,flip,acquisition,meanCounts,samples,views:[a,b]}=result;
const {measured,primary,scatter}=acquisition.detectorResponse!;
assert.equal(a.length,width*height*4);
assert.equal(b.length,a.length);
assert.deepEqual(a,orientRadiograph(acquisition.radiograph,width,height,flip),'A is the standard presentation of the acquired frame');
let changed=0,sum=0,exposed=0,difference=0,masked=0;
for(let y=0;y<height;y++)for(let x=0;x<width;x++){
 const i=y*width+x,j=y*width+(flip?width-1-x:x);
 assert.equal(a[4*i+3],b[4*i+3]);
 if(acquisition.fieldMask[j]){
  exposed++;
  sum+=measured[j];
  assert.ok(primary[j]>0);
  const v=a[4*i];
  assert.equal(b[4*i],v>8?Math.round(8+247*((v-8)/247)**.58):v);
  const d=b[4*i]-v;
  if(d>8)changed++;
  difference+=d;
 }else{
  masked++;
  assert.deepEqual(a.subarray(4*i,4*i+4),b.subarray(4*i,4*i+4));
  assert.equal(measured[j],0);
  assert.equal(scatter[j],0);
 }
}
assert.equal(exposed,samples);
assert.ok(Math.abs(sum/samples-meanCounts)<1e-6);
assert.equal(samples,width*height,'The PA chest preset exposes the full receptor');
assert.ok(changed>samples/2&&difference/samples>20,'The presentation must be visibly different');
assert.throws(()=>chestDisplayCase({...mesh,registration:undefined}),/Registered frontal anatomy/);
console.log('PA chest display-only comparison',{samples,meanCounts,changed,meanGreyLift:difference/samples,masked});
