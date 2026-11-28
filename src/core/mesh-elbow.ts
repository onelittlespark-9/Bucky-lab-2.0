import * as THREE from 'three';
import {GLTFLoader,type GLTF} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
type Point=[number,number,number];
export type BoneTriangle={bone:number;points:[Point,Point,Point];tissue?:'muscle'};
export type ElbowModel={triangles:BoneTriangle[];medial:Point;lateral:Point};
const asset='/anatomy/radregistry-source/';
export async function loadElbowMesh():Promise<ElbowModel>{
 const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
 const [gltf,muscles,response]=await Promise.all([loader.loadAsync(asset+'bones.glb'),loader.loadAsync(asset+'muscles.glb'),fetch(asset+'index.json')]);
 if(!response.ok)throw Error('Anatomical landmarks unavailable');
 const model=await decodeElbowMesh(gltf,await response.json());
 return addElbowMuscles(model,muscles);
}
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
export function hingePoint(p:Point,medial:Point,lateral:Point,flexion:number):Point{
 const a=new THREE.Vector3(...medial),b=new THREE.Vector3(...lateral),pivot=a.clone().add(b).multiplyScalar(.5),axis=b.sub(a).normalize();
 return new THREE.Vector3(...p).sub(pivot).applyAxisAngle(axis,-flexion*Math.PI/180).add(pivot).toArray() as Point;
}
export type ElbowField={x:number;y:number;width:number;height:number};
export type ElbowSettings={flexion:number;view:'AP'|'Lateral';rotation:number;patientX:number;patientY:number;field:ElbowField;kVp:number;mAs:number;tubeAngleDeg?:number;showMuscles?:boolean};
export const ELBOW_PIXELS={width:300,height:240};
export const ELBOW_RECEPTOR_OFFSET_MM=100;
export function elbowPhysicalPoint(model:ElbowModel,settings:ElbowSettings,p:Point,bone:number,muscle=false):Point{
 const pivot=new THREE.Vector3(...model.medial).add(new THREE.Vector3(...model.lateral)).multiplyScalar(.5);
 const weight=muscle?Math.max(0,Math.min(1,(pivot.y+.055-p[1])/.11)):bone?1:0;
 // Approximate smooth joint deformation, not a biomechanical muscle simulation.
 const blend=weight*weight*(3-2*weight);
 const v=new THREE.Vector3(...(blend?hingePoint(p,model.medial,model.lateral,settings.flexion*blend):p)).sub(pivot);
 const angle=(settings.rotation+(settings.view==='Lateral'?90:0))*Math.PI/180,cs=Math.cos(angle),sn=Math.sin(angle);
 return [v.y*1000+settings.patientX,-(v.x*cs-v.z*sn)*1000-settings.patientY,(v.x*sn+v.z*cs)*1000+ELBOW_RECEPTOR_OFFSET_MM];
}
export interface PosedElbow {positions:Float32Array;colours:Float32Array;layers:Uint16Array}
export function poseElbow(model:ElbowModel,settings:ElbowSettings):PosedElbow{
 const tris=model.triangles.filter(t=>!t.tissue||settings.showMuscles!==false);
 const positions=new Float32Array(tris.length*9),colours=new Float32Array(positions.length),layers=new Uint16Array(tris.length);
 let i=0;for(const t of tris){layers[i/9]=t.bone;for(const p of t.points){positions.set(elbowPhysicalPoint(model,settings,p,t.bone,t.tissue==='muscle'),i);colours.set(t.tissue==='muscle'?[.72,.38,.30]:[.92,.83,.66],i);i+=3;}}
 return {positions,colours,layers};
}
export function projectElbow(model:ElbowModel,settings:ElbowSettings,posed=poseElbow(model,settings)){
 const {width:w,height:h}=ELBOW_PIXELS,n=w*h;
 const layerCount=Math.max(3,...new Set(Array.from(posed.layers,n=>n+1)));
 const layers=Array.from({length:layerCount},()=>new Float32Array(n)),depth=new Float32Array(n).fill(-Infinity),shading=new Float32Array(n),isMuscle=new Uint8Array(n);
 const angleTan=Math.tan((settings.tubeAngleDeg??0)*Math.PI/180);
 function screen(i:number):Point{
  const [x,y,z]=posed.positions.subarray(i,i+3);
  return [w/2+x,h/2-y-z*angleTan,z];
 }
 for(let i=0;i<posed.layers.length;i++){
  const bone=posed.layers[i],offset=i*9;
  const a=screen(offset),b=screen(offset+3),c=screen(offset+6);
  const det=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);if(Math.abs(det)<1e-8)continue;
  const xmin=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),xmax=Math.min(w-1,Math.ceil(Math.max(a[0],b[0],c[0]))),
        ymin=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),ymax=Math.min(h-1,Math.ceil(Math.max(a[1],b[1],c[1])));
  const normal=new THREE.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).cross(new THREE.Vector3(c[0]-a[0],c[1]-a[1],c[2]-a[2])).normalize();
  const light=.45+.55*Math.abs(normal.dot(new THREE.Vector3(.25,-.4,.88).normalize()));
  for(let y=ymin;y<=ymax;y++)for(let x=xmin;x<=xmax;x++){
   const u=((x+.5-a[0])*(c[1]-a[1])-(y+.5-a[1])*(c[0]-a[0]))/det;
   const v=((b[0]-a[0])*(y+.5-a[1])-(b[1]-a[1])*(x+.5-a[0]))/det;
   if(u<0||v<0||u+v>1)continue;
   const z=a[2]+u*(b[2]-a[2])+v*(c[2]-a[2]),i=y*w+x;
   layers[bone][i]+=Math.sign(det)*z;
   if(z>depth[i]){depth[i]=z;shading[i]=light;isMuscle[i]=bone>=3?1:0;}
  }
 }
 const surface=new Uint8ClampedArray(n*4),radiograph=new Uint8ClampedArray(n*4);
 for(let i=0;i<n;i++){
  if(Number.isFinite(depth[i]))surface.set((isMuscle[i]?[194,105,93]:[242,226,194]).map(c=>c*shading[i]).concat(255),i*4);
  const x=i%w,y=Math.floor(i/w),f=settings.field,inside=x>=f.x&&x<f.x+f.width&&y>=f.y&&y<f.y+f.height;
  const mm=layers.reduce((sum,layer,index)=>sum+Math.abs(layer[i])*(index<3?1:.22),0)/Math.cos((settings.tubeAngleDeg??0)*Math.PI/180);
  const mu=.038*Math.pow(60/settings.kVp,1.3),signal=1-Math.exp(-mm*mu);
  const gray=inside?Math.max(8,Math.min(245,14+225*signal-6*Math.log(Math.max(.1,settings.mAs/3)))):8;
  radiograph.set([gray,gray,gray,255],i*4);
 }
 return {width:w,height:h,surface,radiograph};
}
