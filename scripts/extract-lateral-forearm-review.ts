/** Export four licensed forearm bones in the same DVC frame as the chest.
 * Run scripts/import-anatomy-models.mjs first. Source geometry only. */
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
const source='public/anatomy/radregistry-source',dir='build/radregistry-source-review/forearm-source';
const revision='ac52bab01f467660d90e9d846398cba278dae59f';
const verified=async(name:string,expected:string)=>{
 const bytes=await readFile(source+'/'+name);
 if(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')!==expected)throw Error('DVC source hash mismatch: '+name);
 return bytes;
};
const [bytes,indexBytes]=await Promise.all([
 verified('bones.glb','13b0531c0cb0a0fe964a596e100c12d5c5949031'),
 verified('index.json','0dd567ae92268daa59fb232b07467de93e9011d4'),
]);
const index=JSON.parse(indexBytes.toString());
await MeshoptDecoder.ready;
const gltf=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
 .parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength) as ArrayBuffer,'');
gltf.scene.updateMatrixWorld(true);
await mkdir(dir,{recursive:true});
const assets=[];
for(const side of ['l','r'])for(const n of ['1210','1230']){
 const name='ta2-'+n+'.'+side;
 if(index.nodes[name]?.layer!=='bones')throw Error('Missing forearm landmark index: '+name);
 const id=gltf.parser.json.nodes.findIndex((node:{name?:string})=>node.name===name);
 if(id<0)throw Error('Missing source bone '+name);
 const node=await gltf.parser.getDependency('node',id) as THREE.Object3D,points:number[]=[];
 const box=new THREE.Box3();
 node.traverse(o=>{
  if(!(o instanceof THREE.Mesh))return;
  const g=o.geometry,p=g.getAttribute('position'),ix=g.getIndex(),q=new THREE.Vector3();
  for(let i=0;i<(ix?ix.count:p.count);i++){
   q.fromBufferAttribute(p,ix?ix.getX(i):i).applyMatrix4(o.matrixWorld);
   box.expandByPoint(q);points.push(q.x*1000,q.y*1000,q.z*1000);
  }
 });
 const registeredBounds=[...box.min.toArray(),...box.max.toArray()];
 if(!points.length||points.length%9||!points.every(Number.isFinite)||
  registeredBounds.some((x,i)=>Math.abs(x-index.nodes[name].box[i])>.003))throw Error('Invalid or displaced source bone '+name);
 const binary=Buffer.alloc(points.length*4);
 points.forEach((n,i)=>binary.writeFloatLE(n,i*4));
 await writeFile(dir+'/'+name+'.f32',binary);
 assets.push({name,triangles:points.length/9,sha256:createHash('sha256').update(binary).digest('hex')});
}
await writeFile(dir+'/manifest.json',JSON.stringify({source:'Data Value Consulting',revision,licence:'CC BY-SA 4.0',frame:'DVC global mm',assets},null,2)+'\n');
console.log('Verified and exported',assets.map(x=>x.name).join(', '));
