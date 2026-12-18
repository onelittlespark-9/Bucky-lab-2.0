import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {loadRegisteredChestCandidate,poseRegionalMesh} from '../src/core/regional-mesh';
import {paRotationGuide} from '../src/core/pa-rotation-guide';

const dir='public/anatomy/radregistry-chest';
const mesh=await loadRegisteredChestCandidate(
 new File([new Uint8Array(gunzipSync(await readFile(dir+'/chest.meshpack.bin')))],'chest.bin'),
 new File([await readFile(dir+'/chest.json')],'chest.json'),
);
const width=350,height=430,mask=new Uint8Array(width*height).fill(1),settings={sidCm:180,tubeAngleDeg:0};
const guide=(rotation:number,flip=true,field=mask)=>paRotationGuide(mesh,poseRegionalMesh(mesh,'Chest','PA erect',rotation,0,0),width,height,settings,flip,field);
const neutral=guide(0),rotated=guide(4),opposite=guide(-4),unflipped=guide(4,false);
assert.ok(neutral&&rotated&&opposite&&unflipped);
assert.equal(guide(4,true,new Uint8Array(width*height)),null,'Hide guides outside the captured field');
const clipped=mask.slice(),point=unflipped.clavicles[0];
clipped[Math.floor(point.y)*width+Math.floor(point.x)]=0;
assert.equal(guide(4,true,clipped),null,'Consult the unflipped captured mask, even for clinical display');
assert.equal(paRotationGuide({...mesh,registration:undefined},poseRegionalMesh(mesh,'Chest','PA erect',4,0,0),width,height,settings,true,mask),null,'Do not guess landmarks for a different source');
assert.ok(Math.abs(rotated.spine.x+unflipped.spine.x-width)<1e-8);
assert.ok(Math.abs(rotated.gapsMm[0]-unflipped.gapsMm[1])<1e-8);
for(const g of [neutral,rotated,opposite]){
 assert.ok(g.clavicles[0].x<g.spine.x&&g.spine.x<g.clavicles[1].x);
 assert.ok(g.clavicles.every(p=>p.y>0&&p.y<height/2));
}
const skew=({gapsMm:[a,b]}:NonNullable<typeof neutral>)=>a-b;
assert.ok(Math.abs(skew(rotated)-skew(neutral))>5);
assert.ok((skew(opposite)-skew(neutral))*(skew(rotated)-skew(neutral))<0);
console.log('PA rotation guide (detector mm)',{neutral,rotated,opposite});
