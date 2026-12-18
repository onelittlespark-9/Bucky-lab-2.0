// Offline contact screen input; never used in the simulator.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {decodeRegionalMesh,poseRegionalMesh,type RegionalRegistration} from '../src/core/regional-mesh';
const path='public/anatomy/regional/knee',data=readFileSync(path+'.bin'),json=readFileSync(path+'.json');
const hash=(b:Buffer)=>createHash('sha256').update(b).digest('hex');
assert.equal(hash(data),'ba9482acd10c3c484c8624f00567da19336534e7648bddca000b5997b5c2a088');
assert.equal(hash(json),'28c04dbb312062c7021877c60765249068412465d5ead5fc2d67b7e34e8d7966');
const reg=JSON.parse(json.toString()) as RegionalRegistration;
const model={...decodeRegionalMesh(Uint8Array.from(data).buffer),registration:reg};
const hinge=reg.hinge!,out=process.argv[2];
assert.ok(out);
assert.deepEqual(reg.bones,['ta2-1360.l','ta2-1390.l','ta2-1397.l','ta2-1427.l']);
assert.deepEqual(hinge.distalLayers,[2,3]);
mkdirSync(out,{recursive:true});
writeFileSync(out+'/registration.json',json);
const raw=[[],[],[],[]] as number[][],posed=[[],[],[],[]] as number[][];
const p=poseRegionalMesh(model,'Knee','AP',0,0,0,43,hinge.distalLayers,hinge.pivot,hinge.axis,hinge.distalDirection).positions;
for(let n=0;n<model.layers.length;n++){
 const k=model.layers[n];
 if(k>=model.boneCount)continue;
 raw[k].push(...model.positions.slice(9*n,9*n+9));
 posed[k].push(...p.slice(9*n,9*n+9));
}
for(let k=0;k<4;k++)for(const [name,arrays] of [['raw',raw],['43',posed]] as const){
 writeFileSync(out+'/'+name+'-'+k+'.bin',Buffer.from(Float32Array.from(arrays[k]).buffer));
}
