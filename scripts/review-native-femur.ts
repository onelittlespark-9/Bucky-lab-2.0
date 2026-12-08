/** Offline research only. The mask caps and incomplete tissues must not be loaded in the app. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {interpolateClosedEnvelope,manifoldRegionalEnvelope} from '../src/core/manifold-envelope';
import {projectElbow,type ElbowModel,type ElbowSettings,type PosedElbow} from '../src/core/mesh-elbow';
import {renderRoomSurface} from '../src/core/room-surface-projection';
import {examiner} from './limb-surface-checks';
import {surfaceTopology} from './pelvis-shared-candidate';

type Vec=[number,number,number];
function obj(file:string,sha:string){
 const bytes=readFileSync(file);
 assert.equal(createHash('sha256').update(bytes).digest('hex'),sha,'Review source SHA-256 mismatch');
 const vertices:Vec[]=[],values:number[]=[];
 for(const line of bytes.toString('utf8').split('\n')){
  if(line.startsWith('v ')){const v=line.trim().split(/\s+/).slice(1).map(Number);assert.ok(v.length===3&&v.every(Number.isFinite));vertices.push(v as Vec);}
  if(line.startsWith('f ')){
   const ids=line.trim().split(/\s+/).slice(1).map(t=>Number(t.split('/')[0])-1);
   assert.ok(ids.length===3&&ids.every(id=>Number.isInteger(id)&&vertices[id]));
   ids.forEach(i=>values.push(...vertices[i]));
  }
 }
 assert.ok(vertices.length&&values.length);
 return {vertices,triangles:Float32Array.from(values)};
}
const [root,fullName,slabName,out,mode]=process.argv.slice(2);
const unfiltered=mode==='--unfiltered';
assert.ok(root&&fullName&&slabName&&out,'Usage: review-native-femur.ts OBJ_DIRECTORY FULL_MASK_BASE SLAB_MASK_BASE EVIDENCE_PREFIX');
const raw=obj(join(root,'FJ2810.obj'),'21406d8210a3e1e6127f1bcfb97d6ebdfa16cb831c1e04de1b04e0aa7efa1148');
const bones=[obj(join(root,'FJ3259.obj'),'103d637aa4c949b20dc9306b1cc0da64625cfddcf8df82719eda73d35ad00183'),
 obj(join(root,'FJ3365.obj'),'fdb4ca8433fbc2c528e2b5e6ed68d659f787febd46401a564920f947f9f76356')];
function mask(base:string){
 const {origin,shape,step,interiorLitres}=JSON.parse(readFileSync(base+'.json','utf8')) as {origin:Vec;shape:Vec;step:number;interiorLitres:number};
 const bytes=readFileSync(base+'.bin'),[nx,ny,nz]=shape;
 assert.equal(bytes.length,nx*ny*nz);
 const solid=(x:number,y:number,z:number)=>!(bytes[(z*ny+y)*nx+x]&8);
 const index=(p:Vec)=>p.map((value,i)=>Math.round((value-origin[i])/step)) as Vec;
 return {origin,shape,step,interiorLitres,solid,index};
}
const full=mask(fullName),slab=mask(slabName),{origin,shape,step}=slab;
assert.deepEqual(full.origin,origin);
assert.deepEqual(full.shape,shape);
assert.equal(full.step,step);
assert.ok(full.interiorLitres>3.42&&full.interiorLitres<3.44);
assert.ok(slab.interiorLitres>20.2&&slab.interiorLitres<20.5);
const span=(m:ReturnType<typeof mask>,p:Vec,axis:0|1)=>{
 const q=m.index(p),lengths:number[]=[];let run=0;
 for(let i=0;i<=m.shape[axis];i++){
  q[axis]=i;if(i<m.shape[axis]&&m.solid(...q))run++;
  else if(run){lengths.push(run*m.step);run=0;}
 }
 return lengths;
};
for(const z of [450,525,620,680]){
 const through=[full,slab].map(m=>span(m,[90,-80,z],1));
 const across=span(slab,[0,-85,z],0);
 assert.equal(through[1].length,1);
 assert.ok(through[0].reduce((a,b)=>a+b,0)<8&&through[1][0]>120);
 assert.equal(across.length,2,'The two thighs must remain separate below the crotch');
 assert.ok(!slab.solid(...slab.index([0,-85,z])),'Never bridge the air gap');
 console.log({z,through,across});
}
for(const bone of bones){
 assert.equal(bone.vertices.filter(p=>full.solid(...full.index(p))).length,0,'Unmodified full source must not be mistaken for a solid');
 assert.equal(bone.vertices.filter(p=>slab.solid(...slab.index(p))).length,bone.vertices.length);
}
// Extract from the same graph as the section proof, without guessing an
// anatomical envelope around the bones. The slab edges are artificial caps.
const z0=Math.floor((353-origin[2])/step)-2,z1=Math.ceil((849-origin[2])/step)+2;
const dims:Vec=[shape[0],shape[1],z1-z0+1],crop:Vec=[origin[0],origin[1],origin[2]+z0*step];
const field=new Uint8Array(dims[0]*dims[1]*dims[2]);
for(let z=0,i=0;z<dims[2];z++)for(let y=0;y<dims[1];y++)for(let x=0;x<dims[0];x++,i++){
 field[i]=Number(slab.solid(x,y,z+z0));
}
const surface=unfiltered?interpolateClosedEnvelope(Float32Array.from(field),dims,crop,step):manifoldRegionalEnvelope(field,field,dims,crop,step,{});
const top=surfaceTopology(surface),inside=examiner(surface);
const lining=bones.map(m=>m.vertices.filter(([x,y,z])=>inside(x,y+.0001871,z+.0002789)).length);
assert.deepEqual(lining,bones.map(m=>m.vertices.length),'No loss of native femur coverage during extraction');
assert.ok(Math.abs(top.volumeMm3/1e6-slab.interiorLitres)<.2);
console.log({fullSkinLitres:full.interiorLitres,slabLitres:slab.interiorLitres,top,lining});
// Swap original superior to detector-plane Y; negate the original depth
// to keep the transform orientation-preserving. Rotation and translation
// are identical on the skin and bones in the two exposure inputs.
function transform(mesh:Float32Array,angle:number,roomDepth:number){
 const s=Math.sin(angle),c=Math.cos(angle),positions=mesh.slice();
 for(let i=0;i<positions.length;i+=3){
  const x=mesh[i],y=mesh[i+2]-601,z=-mesh[i+1]-108;
  positions.set([x*c-z*s,y,x*s+z*c+roomDepth],i);
 }
 return positions;
}
function pose(skin:Float32Array,angle:number,depth:number,skinOnly=false):PosedElbow{
 const meshes=[...bones.map(b=>b.triangles),skin],points=meshes.reduce((t,m)=>t+m.length,0);
 const positions=new Float32Array(points),layers=new Uint16Array(points/9);
 for(let i=0,p=0;i<meshes.length;i++){
  positions.set(transform(meshes[i],angle,depth),p);
  layers.fill(i,p/9,(p+meshes[i].length)/9);
  p+=meshes[i].length;
 }
 // This uses the existing posed-mesh ray projector. Signed depths sum
 // disjoint, oriented intervals; the shell is not a first-to-last chord.
 return {positions,layers,colours:new Float32Array(points),boneCount:2,materialWeights:skinOnly?[0,0,1]:[.78,.78,.22]};
}
const empty:ElbowModel={triangles:[],medial:[0,0,0],lateral:[1,0,0]};
const w=390,h=600,sidCm=110,settings:ElbowSettings={view:'AP',flexion:0,rotation:0,patientX:0,patientY:0,field:{x:0,y:0,width:w,height:h},sidCm,kVp:70,mAs:8};
for(const degrees of [0,15,-15,90,75,105]){
 const a=degrees*Math.PI/180;
 const candidate=transform(surface,a,0);let minimum=Infinity;
 for(let i=2;i<candidate.length;i+=3)minimum=Math.min(minimum,candidate[i]);
 const depth=8-minimum;
 const pair=[raw.triangles,surface].map(skin=>projectElbow(empty,settings,pose(skin,a,depth,true),{width:w,height:h}));
 assert.deepEqual(pair[0].fieldMask,pair[1].fieldMask);
 const absorbed=pair.map(p=>p.lineIntegral.reduce((sum,v)=>sum+v,0));
 assert.ok(absorbed[1]>8*absorbed[0],'Rigid rotations should retain the recovered bulk tissue');
 const x=degrees===90?Math.floor(w/2):degrees===0?Math.floor(w/2+103):-1;
 const y=degrees===90?Math.floor(h/2+118):Math.floor(h/2+88);
 if(x>=0){const values=pair.map(p=>p.lineIntegral[y*w+x]);assert.ok(values[0]<.4&&values[1]>2,'Region must carry a real through-tissue ray');console.log({degrees,centreRay:values});}
 if(degrees===0||degrees===90){
  const posed=pose(surface,a,depth),skinStart=bones.reduce((sum,b)=>sum+b.triangles.length,0);
  const skin=posed.positions.subarray(skinStart);
  const colours=new Float32Array(skin.length);
  for(let i=0;i<colours.length;i+=3){colours[i]=.85;colours[i+1]=.66;colours[i+2]=.53;}
  const eye=renderRoomSurface({positions:skin,colours,kind:'triangles'},
   {sidMm:1100,sourceDistanceMm:1100,tubeAngleDeg:0,detectorWidthMm:w,detectorHeightMm:h,beam:'vertical',field:{x:0,y:0,width:100,height:100}},1,0,true);
  assert.deepEqual([eye.width,eye.height],[w,h]);
  assert.ok(eye.visible>h*w*.22);
  if(degrees===0){
   const gap=Math.floor(h/2+5)*w+Math.floor(w/2);
   assert.equal(eye.data[4*gap+3],0,'The medial gap must be visible in the tube eye');
   assert.ok(pair[1].lineIntegral[gap]<.001,'The same gap must transmit the X-ray');
   // Fixed opaque shaft patch, away from anatomical boundaries.
   const jumps:number[]=[];
   for(let y=245;y<487;y++)for(let x=237;x<321;x++){
    const i=y*w+x;
    for(const j of [x<320?i+1:i,y<486?i+w:i])if(j!==i&&eye.data[4*i+3]===255&&eye.data[4*j+3]===255)
     jumps.push(Math.abs(eye.data[4*i]-eye.data[4*j]));
   }
   assert.ok(jumps.length>39500,'Use a matched interior patch');
   jumps.sort((a,b)=>a-b);
   const opticalP95=jumps[Math.floor(jumps.length*.95)];
   if(!unfiltered)assert.ok(opticalP95<=12,'Reject prominent sample-grid shading in the optical check');
   console.log({opticalP95,unfiltered,adjacentPairs:jumps.length});
  }
  const rgb=Buffer.alloc(w*h*3);
  for(let i=0;i<w*h;i++)for(let j=0;j<3;j++)rgb[3*i+j]=eye.data[4*i+3]?eye.data[4*i+j]:28;
  writeFileSync(out+'-'+degrees+'-eye.ppm',Buffer.concat([Buffer.from('P6\n'+w+' '+h+'\n255\n'),rgb]));
  const images=[projectElbow(empty,settings,pose(raw.triangles,a,depth),{width:w,height:h}),projectElbow(empty,settings,posed,{width:w,height:h})];
  for(let j=0;j<images.length;j++){
   const grayscale=Buffer.alloc(w*h);
   for(let i=0;i<grayscale.length;i++)grayscale[i]=images[j].radiograph[4*i];
   writeFileSync(out+'-'+degrees+'-'+j+'.pgm',Buffer.concat([Buffer.from('P5\n'+w+' '+h+'\n255\n'),grayscale]));
  }
 }
}
