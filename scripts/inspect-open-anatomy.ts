import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
const revision='c050aa7b1bc56ceed668199b01ea017341928d7b',root='https://raw.githubusercontent.com/MervinR07/open-anatomy-3d/'+revision+'/';
const get=async(path:string,sha?:string)=>{const r=await fetch(root+path,{signal:AbortSignal.timeout(120000)});if(!r.ok)throw Error(path+' '+r.status);const b=Buffer.from(await r.arrayBuffer());if(sha&&createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')!==sha)throw Error('Atlas integrity mismatch '+path);return b;};
const catalog=JSON.parse((await get('packages/open-anatomy-3d/catalog.json','a40951e9587e4acee5bba31d89e957604679e486')).toString()) as {key:string;system:string;label:string;anchor?:number[]}[];
const bytes=await get('packages/open-anatomy-3d/models/anatomy-male.glb','f173c5a08e93fb3eef85c64859680b94ad7c2aed');
await MeshoptDecoder.ready;
const gltf=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength) as ArrayBuffer,'');
gltf.scene.updateMatrixWorld(true);
for(const entry of catalog.filter(c=>['skin','lung_l','lung_r','heart','liver','kidney_l','kidney_r','colon','small_intestine','ribs_l','ribs_r','spine_thoracic','sternum','scapula_l','scapula_r'].includes(c.key))){
 const node=gltf.scene.getObjectByName(entry.key);if(!node)throw Error('Missing source node '+entry.key);
 const bounds=new THREE.Box3().setFromObject(node);let triangles=0;
 node.traverse(o=>{if(o instanceof THREE.Mesh)triangles+=(o.geometry.index?.count??o.geometry.getAttribute('position').count)/3});
 if(!triangles||bounds.isEmpty())throw Error('Empty source node '+entry.key);
 console.log('OPEN_ATLAS '+JSON.stringify({key:entry.key,triangles,bounds:[bounds.min.toArray(),bounds.max.toArray()]}));
}
const dir='public/anatomy/open-atlas';await mkdir(dir,{recursive:true});
await writeFile(dir+'/ATTRIBUTION.md',await get('ATTRIBUTION.md'));
