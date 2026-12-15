// Offline export of fixed-source geometry; no app mesh or pose is changed.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {Mesh,Vector3} from 'three';
import {decodeRegionalMesh,withRegionalEnvelope} from '../src/core/regional-mesh';
import {hipLandmarks,referenceHipSetup,setupGeometry} from '../src/core/adapted-hip';
const [source,out]=process.argv.slice(2);
assert.ok(source&&out,'Usage: export-adapted-hip-raise-review.ts <pinned source directory> <output JSON>');
const sha=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');
const blob=(bytes:Buffer)=>createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
const read=(p:string)=>readFileSync(p);
const packed=read('public/anatomy/regional/hip.bin'),metadata=read('public/anatomy/regional/hip.json');
assert.equal(sha(packed),'ba739a3729fe83bd6a2402dc15776176d0bb2bb328a69fb860ea54729f4e5f22');
assert.equal(sha(metadata),'754c95033ca8329be9458a0b6b2070dc74e6ea5e9da45035220177a417d22c13');
const hip=withRegionalEnvelope({...decodeRegionalMesh(Uint8Array.from(packed).buffer),registration:JSON.parse(metadata.toString())});
const native=read(source+'/bones.glb');
assert.equal(blob(native),'13b0531c0cb0a0fe964a596e100c12d5c5949031');
await MeshoptDecoder.ready;
const gltf=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(native).buffer,'');
gltf.scene.updateMatrixWorld(true);
const meshes:Record<string,number[]>={};
for(const side of ['l','r'])for(const code of ['1307','1360','1390','1397','1427']){
 const id='ta2-'+code+'.'+side,n=gltf.parser.json.nodes.findIndex((x:{name:string})=>x.name===id);
 assert.ok(n>=0,id);
 const node=await gltf.parser.getDependency('node',n),tri:number[]=[];
 node.traverse((o:Mesh)=>{
  if(!o.isMesh)return;
  const p=o.geometry.getAttribute('position'),ix=o.geometry.index;
  for(let i=0;i<(ix?ix.count:p.count);i++){
   const v=new Vector3().fromBufferAttribute(p,ix?ix.getX(i):i).applyMatrix4(o.matrixWorld);
   tri.push(v.x*1000-90,v.y*1000-905,v.z*1000+25);
  }
 });
 assert.ok(tri.length>100&&tri.length%9===0,id);
 if(code==='1307'||code==='1360'){
  const k=hip.registration!.bones.indexOf(id);
  assert.ok(k>=0,id);
  const ref=Array.from(hip.layers).flatMap((l,j)=>l===k?Array.from(hip.positions.subarray(j*9,j*9+9)):[]);
  assert.equal(ref.length,tri.length);
  assert.ok(ref.every((v,i)=>Math.abs(v-tri[i])<.16),'Native and packed source frames disagree: '+id);
 }
 meshes[id]=tri;
}
const cases=['Left','Right'].map(side=>{
 const m=hipLandmarks(hip,side as 'Left'|'Right'),s=referenceHipSetup(side as 'Left'|'Right',m),g=setupGeometry(s,side as 'Left'|'Right',m);
 const opposite=hipLandmarks(hip,side==='Left'?'Right':'Left');
 return {side,posterior:m.posterior,midline:m.midline,height:s.height,frame:g,pivot:[opposite.head[0]+opposite.midline,opposite.head[2],opposite.head[1]]};
});
writeFileSync(out,JSON.stringify({meshes,cases}));
