import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {createHash} from 'node:crypto';
await MeshoptDecoder.ready;
const urls=[
 'https://cdn.humanatlas.io/digital-objects/ref-organ/lung-male/v1.3/assets/3d-vh-m-lung.glb',
 'https://cdn.humanatlas.io/digital-objects/ref-organ/heart-male/v1.3/assets/3d-vh-m-heart.glb',
 'https://raw.githubusercontent.com/MervinR07/open-anatomy-3d/c050aa7b1bc56ceed668199b01ea017341928d7b/packages/open-anatomy-3d/models/anatomy-male.glb'
];
for(const url of urls){
 const response=await fetch(url,{signal:AbortSignal.timeout(90000)});
 if(!response.ok){if(url.includes('heart-male')){console.log('Optional heart source unavailable '+response.status);continue;}throw Error(url+' '+response.status);}
 const bytes=await response.arrayBuffer();
 console.log('SOURCE '+url+' SHA256 '+createHash('sha256').update(new Uint8Array(bytes)).digest('hex'));
 const model=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes,'');
 model.scene.updateMatrixWorld(true);
 model.scene.traverse(node=>{
  if(!(node instanceof THREE.Mesh))return;
  if(url.includes('open-anatomy-3d')&&!/lung|heart|rib|skin|diaphragm|pulmonary|bronch/i.test(node.name+' '+node.parent?.name))return;
  const box=new THREE.Box3().setFromObject(node);
  console.log('ORGAN '+JSON.stringify({name:node.name,parent:node.parent?.name,triangles:(node.geometry.index?.count??node.geometry.getAttribute('position').count)/3,bounds:[box.min.toArray(),box.max.toArray()]}));
 });
}
