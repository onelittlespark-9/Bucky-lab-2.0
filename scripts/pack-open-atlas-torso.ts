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

const configs=[
 {region:'Chest',slug:'chest',centre:[0,1.29,0],bones:['ribs_l','ribs_r','spine_thoracic','spine_cervical','sternum','clavicle_l','clavicle_r','scapula_l','scapula_r','humerus_l','humerus_r'],tissues:['skin','lung_l','lung_r','heart','diaphragm','trachea','bronchi','aorta','pulmonary_vessels','chest_muscles_l','chest_muscles_r','back_muscles_l','back_muscles_r','intercostals_l','intercostals_r','deltoid_l','deltoid_r','liver']},
 {region:'Abdomen',slug:'abdomen',centre:[0,1.065,0],bones:['ribs_l','ribs_r','spine_thoracic','spine_lumbar','pelvis','femur_l','femur_r'],tissues:['skin','liver','kidney_l','kidney_r','spleen','stomach','colon','small_intestine','pancreas','bladder','diaphragm','abdominal_muscles','back_muscles_l','back_muscles_r','aorta']}
];
await mkdir('public/anatomy/regional',{recursive:true});await mkdir('public/anatomy/open-atlas',{recursive:true});
await writeFile('public/anatomy/open-atlas/ATTRIBUTION.md',await get('ATTRIBUTION.md'));
await writeFile('public/anatomy/open-atlas/LICENSE-MODELS.md',await get('LICENSE-MODELS.md'));
for(const cfg of configs){
 const names=[...cfg.bones,...cfg.tissues],positions:number[]=[],layers:number[]=[];
 const materials=names.map((key,i)=>i<cfg.bones.length?'bone':key==='skin'?'envelope':key.startsWith('lung_')?'lung':key==='trachea'||key==='bronchi'?'airway':'soft');
 for(let layer=0;layer<names.length;layer++){
  const key=names[layer],node=gltf.scene.getObjectByName(key);
  if(!node||!catalog.some(c=>c.key===key))throw Error('Missing atlas structure '+key);
  const before=layers.length;
  node.traverse(o=>{if(!(o instanceof THREE.Mesh))return;const g=o.geometry as THREE.BufferGeometry,p=g.getAttribute('position'),ix=g.getIndex();
   for(let i=0;i<(ix?ix.count:p.count);i+=3){
    for(let j=0;j<3;j++){const q=new THREE.Vector3().fromBufferAttribute(p,ix?ix.getX(i+j):i+j).applyMatrix4(o.matrixWorld);
     positions.push((q.x-cfg.centre[0])*1000,(q.y-cfg.centre[1])*1000,(q.z-cfg.centre[2])*1000);}
    layers.push(layer);
   }
  });
  if(layers.length===before)throw Error('Empty atlas structure '+key);
 }
 const buffer=new ArrayBuffer(16+layers.length*40),v=new DataView(buffer);
 v.setUint32(0,0x32474d52,true);v.setUint32(4,layers.length,true);v.setUint32(8,names.length,true);v.setUint32(12,cfg.bones.length,true);
 for(let i=0;i<layers.length;i++){const o=16+i*40;v.setUint32(o,layers[i],true);for(let j=0;j<9;j++)v.setFloat32(o+4+j*4,positions[i*9+j],true);}
 if(buffer.byteLength>25*1024*1024)throw Error('Torso regional asset exceeds Workers limit');
 await writeFile('public/anatomy/regional/'+cfg.slug+'.bin',new Uint8Array(buffer));
 await writeFile('public/anatomy/regional/'+cfg.slug+'.json',JSON.stringify({region:cfg.region,bones:cfg.bones,muscles:cfg.tissues,materials,source:'Open Anatomy 3D / BodyParts3D 4.0',licence:'CC BY 4.0',revision,referenceSex:'male',displayY:cfg.region==='Chest'?[-235,330]:[-260,255]}));
 console.log('Packed Open Anatomy '+cfg.region+': '+names.length+' structures, '+layers.length+' triangles, '+buffer.byteLength+' bytes');
}
