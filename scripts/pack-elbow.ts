import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {decodeElbowMesh,addElbowMuscles} from '../src/core/mesh-elbow-source';
import {decodePackedElbow} from '../src/core/mesh-elbow';
const root='public/anatomy/radregistry-source';
await MeshoptDecoder.ready;
async function gltf(name:string){const bytes=await readFile(root+'/'+name);return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength) as ArrayBuffer,'');}
const model=await addElbowMuscles(await decodeElbowMesh(await gltf('bones.glb'),JSON.parse(await readFile(root+'/index.json','utf8'))),await gltf('muscles.glb'));
const buffer=new ArrayBuffer(32+model.triangles.length*40),v=new DataView(buffer);
v.setUint32(0,0x314c4542,true);v.setUint32(4,model.triangles.length,true);
[...model.medial,...model.lateral].forEach((n,i)=>v.setFloat32(8+i*4,n,true));
model.triangles.forEach((t,i)=>{const o=32+i*40;v.setUint16(o,t.bone,true);v.setUint16(o+2,t.tissue?1:0,true);t.points.flat().forEach((n,j)=>v.setFloat32(o+4+j*4,n,true));});
const restored=decodePackedElbow(buffer);
if(restored.triangles.length!==model.triangles.length)throw Error('Packed anatomy mismatch');
if(buffer.byteLength>25*1024*1024)throw Error('Regional elbow exceeds Workers asset limit');
await mkdir('public/anatomy/regional',{recursive:true});
await writeFile('public/anatomy/regional/elbow-left.bin',new Uint8Array(buffer));
console.log('Packed verified elbow anatomy: '+model.triangles.length+' triangles, '+buffer.byteLength+' bytes.');
