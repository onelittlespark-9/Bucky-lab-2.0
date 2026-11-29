import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
const dir='build/radregistry-source-review',source='public/anatomy/radregistry-source';
const report=JSON.parse(await readFile(dir+'/provenance.json','utf8'));
if(!report.registration.passed)throw Error('Unqualified source registration');
const tissue=JSON.parse(await readFile(dir+'/chest-tissues/tissues.json','utf8')) as {name:string;triangles:number}[];
const index=JSON.parse(await readFile(source+'/index.json','utf8')) as {nodes:Record<string,{layer:string;c:number[];box:number[]}>};
await MeshoptDecoder.ready;
const bytes=await readFile(source+'/bones.glb'),gltf=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength) as ArrayBuffer,'');
gltf.scene.updateMatrixWorld(true);
const bones=Object.entries(index.nodes).filter(([id,n])=>n.layer==='bones'&&(/rib|vertebra-t/.test(id)||/^ta2-(1055|1057|1063|1107|1111|1130|1134|1135|1143|1168|1180)\./.test(id)||Math.abs(n.c[0])<.02&&n.c[1]>1.12&&n.c[1]<1.44&&n.c[2]<-.01)).map(([id])=>id);
if(bones.length<35)throw Error('Incomplete thoracic skeleton');
const centre=[0,1290,0],blocks:Buffer[]=[],names=[...bones,...tissue.map(t=>t.name)];
function append(layer:number,xyz:Float32Array){if(xyz.length%9||!xyz.length)throw Error('Invalid geometry '+names[layer]);const b=Buffer.alloc(xyz.length/9*40);for(let i=0;i<xyz.length/9;i++){b.writeUInt32LE(layer,i*40);for(let j=0;j<9;j++)b.writeFloatLE(xyz[i*9+j]-centre[j%3],i*40+4+j*4);}blocks.push(b);}
for(let l=0;l<bones.length;l++){
 const id=gltf.parser.json.nodes.findIndex((n:{name?:string})=>n.name===bones[l]);if(id<0)throw Error('Missing source bone '+bones[l]);const node=await gltf.parser.getDependency('node',id) as THREE.Object3D;const pts:number[]=[];
 node.traverse(o=>{if(!(o instanceof THREE.Mesh))return;const g=o.geometry,p=g.getAttribute('position'),ix=g.getIndex();for(let i=0;i<(ix?ix.count:p.count);i++){const q=new THREE.Vector3().fromBufferAttribute(p,ix?ix.getX(i):i).applyMatrix4(o.matrixWorld);pts.push(q.x*1000,q.y*1000,q.z*1000);}});
 append(l,new Float32Array(pts));
}
for(let i=0;i<tissue.length;i++){const t=tissue[i],b=await readFile(dir+'/chest-tissues/'+t.name+'.f32');if(b.length!==t.triangles*36)throw Error('Tissue byte count mismatch');append(bones.length+i,new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)));}
const count=blocks.reduce((n,b)=>n+b.length/40,0),head=Buffer.alloc(16);[0x32474d52,count,names.length,bones.length].forEach((v,i)=>head.writeUInt32LE(v,i*4));
const binary=Buffer.concat([head,...blocks]);if(binary.length>40*1024*1024)throw Error('Review asset exceeds local loader limit');
const meta={region:'Chest',bones,muscles:tissue.map(t=>t.name),materials:names.map((n,i)=>i<bones.length?'bone':n==='skin'?'envelope':n.startsWith('lung_')?'lung':n==='trachea'||n==='bronchi'?'airway':'soft'),source:'Data Value Consulting anatomy + registered BodyParts3D 4.3 skin and organs',sourceKind:'radregistry-credited-candidate',licence:'CC BY-SA 4.0; BodyParts3D CC BY-SA 2.1 Japan',sourceDOI:'',sourceCredits:'https://www.radregistryprep.com/credits',registrationStatus:'Skeletal landmark registration passed; organ overlap, skin fit, articulation and clinical validation pending',referenceSex:'male',displayY:[-255,330],binarySha256:createHash('sha256').update(binary).digest('hex'),sourceRegistration:report.registration,tissueProvenance:tissue,sourceRevisions:report.sources,limitations:report.limitations};
const out=dir+'/chest-review';await mkdir(out,{recursive:true});await writeFile(out+'/chest.bin',binary);await writeFile(out+'/chest.json',JSON.stringify(meta,null,2));await writeFile(out+'/SOURCE.txt','Data Value Consulting (lucgrn3/anatomy-models), CC BY-SA 4.0; BodyParts3D © DBCLS, CC BY-SA 2.1 Japan. Bucky Lab registered and combined geometry. See source manifest and per-node credits. Review-only candidate; no RadRegistry downstream files used.\n');console.log('Packed source-parity chest',names.length,count,binary.length);
