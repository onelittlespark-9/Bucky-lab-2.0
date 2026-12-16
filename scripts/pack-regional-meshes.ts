import {readFile,mkdir,writeFile} from 'node:fs/promises';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {MESH_REGIONS,meshSlug,type MeshRegion} from '../src/core/mesh-regions';
type NodeInfo={layer:string;ta2:string;c:number[];box:number[]};
const root='public/anatomy/radregistry-source',index=JSON.parse(await readFile(root+'/index.json','utf8')) as {nodes:Record<string,NodeInfo>;adjacency:Record<string,string[]>;landmarks:Record<string,{bone:string;p:number[]}>};
await MeshoptDecoder.ready;
const bytes=await readFile(root+'/bones.glb');
const gltf=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength) as ArrayBuffer,'');
gltf.scene.updateMatrixWorld(true);
const muscleBytes=await readFile(root+'/muscles.glb');
const muscleGltf=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(muscleBytes.buffer.slice(muscleBytes.byteOffset,muscleBytes.byteOffset+muscleBytes.byteLength) as ArrayBuffer,'');
muscleGltf.scene.updateMatrixWorld(true);
const ligamentBytes=await readFile(root+'/ligaments.glb');
const ligamentGltf=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(ligamentBytes.buffer.slice(ligamentBytes.byteOffset,ligamentBytes.byteOffset+ligamentBytes.byteLength) as ArrayBuffer,'');
ligamentGltf.scene.updateMatrixWorld(true);
const left=(id:string)=>id.endsWith('.l');
const hand=(id:string)=>left(id)&&(/finger|thumb|metacarpal/.test(id)||/^ta2-125[0-9]\.l$|^ta2-1269\.l$/.test(id));
const foot=(id:string)=>left(id)&&(/toe|metatarsal/.test(id)||/^ta2-(1448|1468|1484|1486|1487|1488|1489|1500|1502|1514)\.l$/.test(id));
const arm=(id:string)=>['ta2-1210.l','ta2-1230.l'].includes(id);
// Include native calf bellies alongside the full tibia/fibula. The distal
// selector alone misses these muscles because they start above 90 mm.
const proximalFootCalf=new Set(['ta2-2658.l','ta2-2659.l','ta2-2660.l']);
const leg=(id:string)=>['ta2-1397.l','ta2-1427.l'].includes(id);
const knee=(id:string)=>leg(id)||['ta2-1360.l','ta2-1390.l'].includes(id);
const shoulderBones=new Set(['ta2-1143.l','ta2-1168.l','ta2-1180.l','ta2-1107.l','ta2-1111.l']);
const hipBones=new Set(['ta2-1307.l','ta2-1307.r','ta2-1071.m','ta2-1360.l','ta2-1360.r']);
const axial=(v:NodeInfo,min:number,max:number)=>Math.abs(v.c[0])<.025&&v.c[1]>=min&&v.c[1]<=max&&v.c[2]<.02;
const config:Record<Exclude<MeshRegion,'Chest'|'Abdomen'>,{pick:(id:string,v:NodeInfo)=>boolean;centre:number[];axis:'long'|'foot'|'head';minY?:number;maxY?:number}>={
 'Shoulder':{pick:id=>shoulderBones.has(id),centre:[.15,1.41,-.035],axis:'long'},
 'Humerus':{pick:id=>shoulderBones.has(id)||arm(id),centre:[.198,1.25,-.033],axis:'long'},
 'Hip':{pick:id=>hipBones.has(id),centre:[.09,.905,-.025],axis:'long'},
 'Femur':{pick:id=>id==='ta2-1360.l'||id==='ta2-1390.l'||id==='ta2-1397.l'||id==='ta2-1307.l',centre:[.09,.665,-.027],axis:'long'},
 'Pelvis':{pick:(id,v)=>hipBones.has(id)||axial(v,.92,1.08),centre:[0,.93,-.015],axis:'long'},
 'Cervical spine':{pick:(id,v)=>axial(v,1.445,1.55)||id==='ta2-1063.m',centre:[0,1.49,-.022],axis:'head'},
 'Thoracic spine':{pick:(id,v)=>axial(v,1.14,1.444)||(/rib/.test(id)&&v.c[1]>1.15),centre:[0,1.29,-.048],axis:'long'},
 'Lumbar spine':{pick:(id,v)=>axial(v,.96,1.14)||id==='ta2-1071.m',centre:[0,1.055,-.025],axis:'long'},
 'Forearm':{pick:id=>arm(id)||hand(id)||id==='ta2-1180.l',centre:[.245,.975,-.018],axis:'long',minY:.78,maxY:1.14},
 'Wrist':{pick:id=>arm(id)||hand(id),centre:[.26,.852,.019],axis:'long',minY:.76,maxY:.98},
 'Hand':{pick:id=>arm(id)||hand(id),centre:[.272,.79,.035],axis:'long',minY:.68,maxY:.92},
 'Knee':{pick:knee,centre:[.09,.444,-.024],axis:'long',minY:.31,maxY:.59},
 'Tibia/fibula':{pick:id=>knee(id)||foot(id),centre:[.086,.25,-.035],axis:'long',minY:.035,maxY:.49},
 'Ankle':{pick:id=>leg(id)||foot(id),centre:[.085,.075,-.03],axis:'long',minY:0,maxY:.22},
 'Foot':{pick:id=>leg(id)||foot(id),centre:[.09,.037,.025],axis:'foot',minY:0,maxY:.12},
 'Facial bones':{pick:(id,v)=>v.c[1]>1.49&&v.box[1]>1.46&&!id.includes('vertebra'),centre:[0,1.59,0],axis:'head'}
};

const centroid=(id:string)=>{const v=index.nodes[id];if(!v)throw Error('Missing frame landmark '+id);return new THREE.Vector3(...v.c as [number,number,number]);};
const wrist=centroid('ta2-1250.l').add(centroid('ta2-1252.l')).add(centroid('ta2-1255.l')).multiplyScalar(1/3);
const middle=centroid('ta2-x-distal-phalanx-of-middle-finger.l');
const longitudinal=middle.clone().sub(wrist).normalize();
const transverse=centroid('ta2-x-proximal-phalanx-of-index-finger.l').sub(centroid('ta2-x-proximal-phalanx-of-little-finger.l'));
transverse.addScaledVector(longitudinal,-transverse.dot(longitudinal)).normalize();
const dorsal=transverse.clone().cross(longitudinal).normalize();
// Match the source dorsal direction rather than using the upright global body axes.
if(dorsal.z>0){dorsal.negate();transverse.negate();}

await mkdir('public/anatomy/regional',{recursive:true});
for(const region of MESH_REGIONS){
 if(region==='Chest'||region==='Abdomen')continue;
 const c=config[region],names=Object.entries(index.nodes).filter(([id,v])=>v.layer==='bones'&&c.pick(id,v)).map(([id])=>id);
 const boneCount=names.length;
 const muscles=Object.entries(index.nodes).filter(([id,v])=>{if(v.layer!=='muscles')return false;const [x,y]=v.c;const [,,,X,Y]=v.box;const lower=v.box[1];if(region==='Shoulder'||region==='Humerus'){
  const upperArm=left(id)&&x>.08&&y>1.05&&y<1.5&&lower<1.44;
  // Forearm source tissue adjacent to either packed forearm bone. The
  // wrist/hand is not the target; do not add layers with long hand tendons.
  const distal=region==='Humerus'&&left(id)&&x>.18&&y>.83&&y<1.05&&lower>=.81
   &&index.adjacency[v.ta2]?.some(k=>k==='1210'||k==='1230');
  return upperArm||distal;
 }
 if(region==='Hip'||region==='Femur'){
  // Hip already packs both femora. Use each muscle's native contralateral
  // mesh when its left partner matches the selector; no reflected geometry.
  const source=left(id)?v:region==='Hip'&&id.endsWith('.r')?index.nodes[id.slice(0,-1)+'l']:undefined;
  return source?.layer==='muscles'&&source.c[0]<.19&&source.c[1]>.42&&source.c[1]<1.08&&source.box[1]<.95&&source.box[4]>.60;
 }
 if(region==='Pelvis')return Math.abs(x)<.17&&y>.76&&y<1.12&&lower<1.02&&Y>.88;
 if(region==='Cervical spine')return Math.abs(x)<.10&&y>1.39&&y<1.57&&lower<1.55&&Y>1.45;
 if(region==='Thoracic spine')return Math.abs(x)<.13&&y>1.12&&y<1.46&&lower<1.42&&Y>1.18;
 if(region==='Lumbar spine')return Math.abs(x)<.12&&y>.92&&y<1.22&&lower<1.15&&Y>.97;
 if(region==='Facial bones')return y>1.49&&lower>1.45&&Y<1.75;if(!left(id))return false;if(region==='Foot'&&proximalFootCalf.has(id))return true;if(['Hand','Wrist','Forearm'].includes(region))return x>.18&&y<1.13&&y>.69&&lower<(region==='Forearm'?1.12:region==='Wrist'?.91:.86)&&Y>(region==='Hand'?.70:region==='Wrist'?.78:.83);return x<.18&&y<.85&&lower<(region==='Knee'?.48:region==='Tibia/fibula'?.49:region==='Ankle'?.13:.09)&&Y>(region==='Knee'?.40:region==='Tibia/fibula'?.08:.01);}).map(([id])=>id);
 const bounds=names.map(id=>index.nodes[id].box);
 const low=[0,1,2].map(i=>Math.min(...bounds.map(b=>b[i]))-.008),high=[0,1,2].map(i=>Math.max(...bounds.map(b=>b[i+3]))+.008);
 // Select registered connective meshes in the bony region; prioritise the
 // examination centre if the packed format's 256-layer budget is exceeded.
 const shoulderRegion=region==='Shoulder'||region==='Humerus',localBones=new Set(names.map(id=>index.nodes[id].ta2));
 const relevantConnective=(v:NodeInfo)=>{
  if(!shoulderRegion)return true;
  const neighbours=index.adjacency[v.ta2]??[];
  return neighbours.some(k=>localBones.has(k))&&(region!=='Humerus'||!neighbours.some(k=>hand('ta2-'+k+'.l')));
 };
 const candidates=Object.entries(index.nodes).filter(([id,v])=>v.layer==='ligaments'&&relevantConnective(v)&&v.c.every((q,i)=>q>=low[i]&&q<=high[i])&&(!c.minY||v.c[1]>=c.minY)&&(!c.maxY||v.c[1]<=c.maxY)).sort((a,b)=>a[1].c.reduce((sum,q,i)=>sum+(q-c.centre[i])**2,0)-b[1].c.reduce((sum,q,i)=>sum+(q-c.centre[i])**2,0));
 const connective=candidates.slice(0,Math.max(0,255-names.length-muscles.length)).map(([id])=>id);
 names.push(...muscles,...connective);
 const positions:number[]=[],layers:number[]=[];
 const footLegacyGridMin=region==='Foot'?[Infinity,Infinity,Infinity]:undefined;
 // Keep complete source triangles; clip only the positioning/attenuation field at runtime, never amputate individual triangles.
 for(let layer=0;layer<names.length;layer++){
  const asset=layer<boneCount?gltf:layer<boneCount+muscles.length?muscleGltf:ligamentGltf;
  const id=asset.parser.json.nodes.findIndex((v:{name?:string})=>v.name===names[layer]);if(id<0)throw Error('Missing source bone '+names[layer]);
  const node=await asset.parser.getDependency('node',id) as THREE.Object3D;
  node.traverse(obj=>{if(!(obj instanceof THREE.Mesh))return;const g=obj.geometry as THREE.BufferGeometry,p=g.getAttribute('position'),ix=g.getIndex();
   for(let i=0;i<(ix?ix.count:p.count);i+=3){const points=[0,1,2].map(j=>new THREE.Vector3().fromBufferAttribute(p,ix?ix.getX(i+j):i+j).applyMatrix4(obj.matrixWorld));
    // Keep whole meshes for attenuation; do not discard triangles at arbitrary crop boundaries.
    for(const q of points){const x=(q.x-c.centre[0])*1000,y=(q.y-c.centre[1])*1000,z=(q.z-c.centre[2])*1000;const relative=new THREE.Vector3(x,y,z);const coordinates=region==='Hand'||region==='Wrist'?[relative.dot(transverse),relative.dot(longitudinal),relative.dot(dorsal)]:c.axis==='foot'?[x,z,y]:[x,y,z];positions.push(...coordinates);
     if(footLegacyGridMin&&!proximalFootCalf.has(names[layer]))for(let k=0;k<3;k++)footLegacyGridMin[k]=Math.min(footLegacyGridMin[k],Math.fround(coordinates[k]));}layers.push(layer);
   }
  });
 }
 if(boneCount<2||!muscles.length||!layers.length)throw Error('Empty regional geometry '+region);
 const buffer=new ArrayBuffer(16+layers.length*40),v=new DataView(buffer);v.setUint32(0,0x32474d52,true);v.setUint32(4,layers.length,true);v.setUint32(8,names.length,true);v.setUint32(12,boneCount,true);
 for(let i=0;i<layers.length;i++){const o=16+i*40;v.setUint32(o,layers[i],true);for(let j=0;j<9;j++)v.setFloat32(o+4+j*4,positions[i*9+j],true);}
 if(buffer.byteLength>25*1024*1024)throw Error('Regional mesh exceeds asset limit');
 await writeFile('public/anatomy/regional/'+meshSlug(region)+'.bin',new Uint8Array(buffer));
 const frame=(v:THREE.Vector3)=>region==='Hand'||region==='Wrist'?new THREE.Vector3(v.dot(transverse),v.dot(longitudinal),v.dot(dorsal)):c.axis==='foot'?new THREE.Vector3(v.x,v.z,v.y):v;
 const point=(key:string)=>{const l=index.landmarks[key];if(!l)throw Error('Missing joint landmark '+key);return new THREE.Vector3(...l.p as [number,number,number]);};
 let hinge:undefined|{pivot:number[];axis:number[];distalLayers:number[];distalDirection:number[]};
 const footAnkleZ=region==='Foot'?frame(point('1423').add(point('1440')).multiplyScalar(.5).sub(new THREE.Vector3(...c.centre as [number,number,number])).multiplyScalar(1000)).z:undefined;
 const jointConfig=region==='Knee'?{a:'1398',b:'1409',pick:(id:string)=>leg(id)}:region==='Wrist'||region==='Hand'?{a:'1225',b:'1245',pick:hand}:region==='Ankle'?{a:'1423',b:'1440',pick:foot}:null;
 if(jointConfig){
  const a=point(jointConfig.a),b=point(jointConfig.b),anchor=a.clone().add(b).multiplyScalar(.5);
  if(region==='Hand'||region==='Wrist'){
   // The styloids give a transverse axis, not a hinge centre for a
   // rigid carpal block. Use the scaphoid/lunate level along the native
   // hand axis; preserve the transverse/depth coordinates and neutral pose.
   const proximalRow=centroid('ta2-1250.l').add(centroid('ta2-1252.l')).multiplyScalar(.5);
   anchor.addScaledVector(longitudinal,proximalRow.sub(anchor).dot(longitudinal));
  }
  const pivot=anchor.sub(new THREE.Vector3(...c.centre as [number,number,number])).multiplyScalar(1000);
  const axis=frame(b.clone().sub(a)).normalize(),distalLayers=names.flatMap((id,i)=>i<boneCount&&jointConfig.pick(id)?[i]:[]);
  if(!distalLayers.length)throw Error('Joint has no distal bone geometry');
  const direction=frame(region==='Hand'||region==='Wrist'?longitudinal.clone():region==='Ankle'?new THREE.Vector3(0,-1,.5):new THREE.Vector3(0,-1,0)).normalize();
  hinge={pivot:frame(pivot).toArray(),axis:axis.toArray(),distalLayers,distalDirection:direction.toArray()};
 }
 await writeFile('public/anatomy/regional/'+meshSlug(region)+'.json',JSON.stringify({region,bones:names.slice(0,boneCount),muscles:[...muscles,...connective],connective,connectiveCandidates:candidates.length,hipMidlineX:region==='Hip'?-c.centre[0]*1000:undefined,footAnkleZ,footLegacyGridMin,source:'Data Value Consulting / Z-Anatomy / BodyParts3D; per-node credits in source index',licence:'CC BY-SA 4.0',hinge}));
 console.log('Packed '+region+': '+boneCount+' bones, '+muscles.length+' muscles, '+connective.length+' / '+candidates.length+' connective structures, '+layers.length+' triangles');
}
