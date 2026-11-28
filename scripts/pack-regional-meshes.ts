import {readFile,mkdir,writeFile} from 'node:fs/promises';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {MESH_REGIONS,meshSlug,type MeshRegion} from '../src/core/mesh-regions';
type NodeInfo={layer:string;c:number[];box:number[]};
const root='public/anatomy/radregistry-source',index=JSON.parse(await readFile(root+'/index.json','utf8')) as {nodes:Record<string,NodeInfo>;landmarks:Record<string,{bone:string;p:number[]}>};
await MeshoptDecoder.ready;
const bytes=await readFile(root+'/bones.glb');
const gltf=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength) as ArrayBuffer,'');
gltf.scene.updateMatrixWorld(true);
const muscleBytes=await readFile(root+'/muscles.glb');
const muscleGltf=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(muscleBytes.buffer.slice(muscleBytes.byteOffset,muscleBytes.byteOffset+muscleBytes.byteLength) as ArrayBuffer,'');
muscleGltf.scene.updateMatrixWorld(true);
const left=(id:string)=>id.endsWith('.l');
const hand=(id:string)=>left(id)&&(/finger|thumb|metacarpal/.test(id)||/^ta2-125[0-9]\.l$|^ta2-1269\.l$/.test(id));
const foot=(id:string)=>left(id)&&(/toe|metatarsal/.test(id)||/^ta2-(1448|1468|1484|1486|1487|1488|1489|1500|1502|1514)\.l$/.test(id));
const arm=(id:string)=>['ta2-1210.l','ta2-1230.l'].includes(id);
const leg=(id:string)=>['ta2-1397.l','ta2-1427.l'].includes(id);
const knee=(id:string)=>leg(id)||['ta2-1360.l','ta2-1390.l'].includes(id);
const config:Record<MeshRegion,{pick:(id:string,v:NodeInfo)=>boolean;centre:number[];axis:'long'|'foot'|'head';minY?:number;maxY?:number}>={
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
 const c=config[region],names=Object.entries(index.nodes).filter(([id,v])=>v.layer==='bones'&&c.pick(id,v)).map(([id])=>id);
 const boneCount=names.length;
 const muscles=Object.entries(index.nodes).filter(([id,v])=>{if(v.layer!=='muscles')return false;const [x,y]=v.c;const [,,,X,Y]=v.box;const lower=v.box[1];if(region==='Facial bones')return y>1.49&&lower>1.45&&Y<1.75;if(!left(id))return false;if(['Hand','Wrist','Forearm'].includes(region))return x>.18&&y<1.13&&y>.69&&lower<(region==='Forearm'?1.12:region==='Wrist'?.91:.86)&&Y>(region==='Hand'?.70:region==='Wrist'?.78:.83);return x<.18&&y<.85&&lower<(region==='Knee'?.48:region==='Tibia/fibula'?.49:region==='Ankle'?.13:.09)&&Y>(region==='Knee'?.40:region==='Tibia/fibula'?.08:.01);}).map(([id])=>id);
 names.push(...muscles);
 const positions:number[]=[],layers:number[]=[];
 // Keep complete source triangles; clip only the positioning/attenuation field at runtime, never amputate individual triangles.
 for(let layer=0;layer<names.length;layer++){
  const asset=layer<boneCount?gltf:muscleGltf;
  const id=asset.parser.json.nodes.findIndex((v:{name?:string})=>v.name===names[layer]);if(id<0)throw Error('Missing source bone '+names[layer]);
  const node=await asset.parser.getDependency('node',id) as THREE.Object3D;
  node.traverse(obj=>{if(!(obj instanceof THREE.Mesh))return;const g=obj.geometry as THREE.BufferGeometry,p=g.getAttribute('position'),ix=g.getIndex();
   for(let i=0;i<(ix?ix.count:p.count);i+=3){const points=[0,1,2].map(j=>new THREE.Vector3().fromBufferAttribute(p,ix?ix.getX(i+j):i+j).applyMatrix4(obj.matrixWorld));
    // Keep whole meshes for attenuation; do not discard triangles at arbitrary crop boundaries.
    for(const q of points){const x=(q.x-c.centre[0])*1000,y=(q.y-c.centre[1])*1000,z=(q.z-c.centre[2])*1000;const relative=new THREE.Vector3(x,y,z);positions.push(...(region==='Hand'||region==='Wrist'?[relative.dot(transverse),relative.dot(longitudinal),relative.dot(dorsal)]:c.axis==='foot'?[x,z,y]:[x,y,z]));}layers.push(layer);
   }
  });
 }
 if(names.length<2||!layers.length)throw Error('Empty regional geometry '+region);
 const buffer=new ArrayBuffer(16+layers.length*40),v=new DataView(buffer);v.setUint32(0,0x32474d52,true);v.setUint32(4,layers.length,true);v.setUint32(8,names.length,true);v.setUint32(12,boneCount,true);
 for(let i=0;i<layers.length;i++){const o=16+i*40;v.setUint32(o,layers[i],true);for(let j=0;j<9;j++)v.setFloat32(o+4+j*4,positions[i*9+j],true);}
 if(buffer.byteLength>25*1024*1024)throw Error('Regional mesh exceeds asset limit');
 await writeFile('public/anatomy/regional/'+meshSlug(region)+'.bin',new Uint8Array(buffer));
 const frame=(v:THREE.Vector3)=>region==='Hand'||region==='Wrist'?new THREE.Vector3(v.dot(transverse),v.dot(longitudinal),v.dot(dorsal)):c.axis==='foot'?new THREE.Vector3(v.x,v.z,v.y):v;
 const point=(key:string)=>{const l=index.landmarks[key];if(!l)throw Error('Missing joint landmark '+key);return new THREE.Vector3(...l.p as [number,number,number]);};
 let hinge:undefined|{pivot:number[];axis:number[];distalLayers:number[];distalDirection:number[]};
 const jointConfig=region==='Knee'?{a:'1398',b:'1409',pick:(id:string)=>leg(id)}:region==='Wrist'||region==='Hand'?{a:'1225',b:'1245',pick:hand}:region==='Ankle'?{a:'1423',b:'1440',pick:foot}:null;
 if(jointConfig){
  const a=point(jointConfig.a),b=point(jointConfig.b),pivot=a.clone().add(b).multiplyScalar(.5).sub(new THREE.Vector3(...c.centre as [number,number,number])).multiplyScalar(1000);
  const axis=frame(b.clone().sub(a)).normalize(),distalLayers=names.flatMap((id,i)=>i<boneCount&&jointConfig.pick(id)?[i]:[]);
  if(!distalLayers.length)throw Error('Joint has no distal bone geometry');
  const direction=frame(region==='Hand'||region==='Wrist'?longitudinal.clone():region==='Ankle'?new THREE.Vector3(0,-1,.5):new THREE.Vector3(0,-1,0)).normalize();
  hinge={pivot:frame(pivot).toArray(),axis:axis.toArray(),distalLayers,distalDirection:direction.toArray()};
 }
 await writeFile('public/anatomy/regional/'+meshSlug(region)+'.json',JSON.stringify({region,bones:names.slice(0,boneCount),muscles,source:'Data Value Consulting / Z-Anatomy / BodyParts3D; per-node credits in source index',licence:'CC BY-SA 4.0',hinge}));
 console.log('Packed '+region+': '+boneCount+' bones, '+muscles.length+' muscles, '+layers.length+' triangles');
}
