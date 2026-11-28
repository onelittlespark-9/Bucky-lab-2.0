import * as THREE from 'three';
import type {GLTF} from 'three/addons/loaders/GLTFLoader.js';
import type {ElbowModel,BoneTriangle} from './mesh-elbow';
type Point=[number,number,number];
export async function decodeElbowMesh(gltf:GLTF,index:{landmarks:Record<string,{p:Point}>}):Promise<ElbowModel>{
 const names=['ta2-1180.l','ta2-1210.l','ta2-1230.l'],triangles:BoneTriangle[]=[];
 gltf.scene.updateMatrixWorld(true);
 for(let bone=0;bone<names.length;bone++){
  const id=gltf.parser.json.nodes.findIndex((n:{name?:string})=>n.name===names[bone]);
  if(id<0)throw Error('Missing bone '+names[bone]);
  const root=await gltf.parser.getDependency('node',id) as THREE.Object3D;
  let found=0;
  root.traverse(obj=>{
   if(!(obj instanceof THREE.Mesh))return;
   const g=obj.geometry as THREE.BufferGeometry,p=g.getAttribute('position'),ix=g.getIndex();
   if(!p)throw Error('Missing mesh vertices');
   const vertex=(i:number):Point=>new THREE.Vector3().fromBufferAttribute(p,i).applyMatrix4(obj.matrixWorld).toArray() as Point;
   for(let i=0;i<(ix?ix.count:p.count);i+=3){
    triangles.push({bone,points:[vertex(ix?ix.getX(i):i),vertex(ix?ix.getX(i+1):i+1),vertex(ix?ix.getX(i+2):i+2)]});found++;
   }
  });
  if(!found)throw Error('Empty bone '+names[bone]);
 }
 const medial=index.landmarks['1207']?.p as Point,lateral=index.landmarks['1209']?.p as Point;
 if(![medial,lateral].every(p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)))throw Error('Invalid elbow landmarks');
 return {triangles,medial,lateral};
}
// Source muscles are individually named and share the bone coordinate frame.
const muscleIds=['2465','2466','2469','2472','2473','2474','2479','2480','2481','2482','2484','2485','2487','2488','2491','2492','2496','2497','2499','2500','2506','2508','2509','2510','2512','2516','2517'];
export async function addElbowMuscles(model:ElbowModel,gltf:GLTF):Promise<ElbowModel>{
 const triangles=[...model.triangles];gltf.scene.updateMatrixWorld(true);
 for(let n=0;n<muscleIds.length;n++){
  const name='ta2-'+muscleIds[n]+'.l',id=gltf.parser.json.nodes.findIndex((v:{name?:string})=>v.name===name);
  if(id<0)throw Error('Missing source muscle '+name);
  const root=await gltf.parser.getDependency('node',id) as THREE.Object3D;let count=0;
  root.traverse(obj=>{if(!(obj instanceof THREE.Mesh))return;
   const g=obj.geometry as THREE.BufferGeometry,p=g.getAttribute('position'),ix=g.getIndex();
   if(!p)throw Error('Missing muscle positions');
   const vertex=(i:number):Point=>new THREE.Vector3().fromBufferAttribute(p,i).applyMatrix4(obj.matrixWorld).toArray() as Point;
   for(let i=0;i<(ix?ix.count:p.count);i+=3){triangles.push({bone:n+3,tissue:'muscle',points:[vertex(ix?ix.getX(i):i),vertex(ix?ix.getX(i+1):i+1),vertex(ix?ix.getX(i+2):i+2)]});count++;}
  });if(!count)throw Error('Empty source muscle '+name);
 }
 return {...model,triangles};
}
