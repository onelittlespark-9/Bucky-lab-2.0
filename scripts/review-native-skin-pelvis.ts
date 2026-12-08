/** Offline research only. The mask caps and incomplete tissues must not be loaded in the app. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {manifoldRegionalEnvelope} from '../src/core/manifold-envelope';
import {projectElbow,type ElbowModel,type ElbowSettings,type PosedElbow} from '../src/core/mesh-elbow';
import {receptorPoint,renderRoomSurface} from '../src/core/room-surface-projection';
import {compareNativePelvisRays,nativeTransverseOpenings} from './native-pelvis-ray-comparison';
import {transferSourceNormals,compareOptical} from './native-pelvis-optical-review';
import {examiner} from './limb-surface-checks';
import {simplifyReviewSurface,surfaceTopology} from './pelvis-shared-candidate';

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
function mask(base:string){
 const {origin,shape,step,interiorLitres}=JSON.parse(readFileSync(base+'.json','utf8')) as {origin:Vec;shape:Vec;step:number;interiorLitres:number};
 const bytes=readFileSync(base+'.bin'),[nx,ny,nz]=shape;
 assert.equal(bytes.length,nx*ny*nz);
 const solid=(x:number,y:number,z:number)=>!(bytes[(z*ny+y)*nx+x]&8);
 const index=(p:Vec)=>p.map((value,i)=>Math.round((value-origin[i])/step)) as Vec;
 return {origin,shape,step,interiorLitres,solid,index};
}
const [root,maskName,out,mode]=process.argv.slice(2);
const shade=mode==='--shading',compress=mode==='--compact'||shade;
assert.ok(!mode||compress);
assert.ok(root&&maskName&&out,'Usage: review-native-skin-pelvis.ts OBJ_DIRECTORY BOUNDED_MASK_BASE EVIDENCE_PREFIX [--compact|--shading]');
const raw=obj(join(root,'FJ2810.obj'),'21406d8210a3e1e6127f1bcfb97d6ebdfa16cb831c1e04de1b04e0aa7efa1148');
const bones=[
 ['right hip bone','FJ3152','00d8a475c88eb095eae690abaf09afada3b40c2350e20596b7b9ed438df12fcb'],
 ['left hip bone','FJ3288','27a4c06745034cacda0118bbec67506d41849282c6bee7d103a69c723ddcecc8'],
 ['sacrum','FJ3393','5390914955b434b01c0328929479926c45ef65b7cf251ba71b200d7c3322a47d'],
 ['left femur','FJ3259','103d637aa4c949b20dc9306b1cc0da64625cfddcf8df82719eda73d35ad00183'],
 ['right femur','FJ3365','fdb4ca8433fbc2c528e2b5e6ed68d659f787febd46401a564920f947f9f76356'],
 ['L3','FJ3162','b7c4cd93b0b6a17d941df8500cc600182a27f50042adf73c769d8347e1258943'],
].map(([name,file,sha])=>({name,...obj(join(root,file+'.obj'),sha)}));
// This is a fixed anatomical crop of the proven lower mask, not a registration
// driven by the selected detector. The artificial caps are outside every ray.
const source=mask(maskName),{origin,shape,step}=source,centre=845,low=580,high=1110;
assert.ok(step<=2&&source.interiorLitres>67&&source.interiorLitres<67.2);
const indexLow=Math.ceil((low-origin[2])/step),indexHigh=Math.floor((high-origin[2])/step);
const dims:Vec=[shape[0],shape[1],indexHigh-indexLow+5];
const crop:Vec=[origin[0],origin[1],origin[2]+(indexLow-2)*step];
const field=new Uint8Array(dims[0]*dims[1]*dims[2]),plane=dims[0]*dims[1];
for(let z=indexLow;z<=indexHigh;z++)for(let y=0;y<dims[1];y++)for(let x=0;x<dims[0];x++)
 field[(z-indexLow+2)*plane+y*dims[0]+x]=Number(source.solid(x,y,z));
const skin=manifoldRegionalEnvelope(field,field,dims,crop,step,{});
const topology=surfaceTopology(skin);
const boneCoverage=(surface:Float32Array)=>{
 const inside=examiner(surface);
 return bones.map(b=>{
 const samples=b.vertices.filter(p=>p[2]>low+step&&p[2]<high-step);
 return {name:b.name,total:samples.length,escaped:samples.filter(([x,y,z])=>!inside(x,y+.0001871,z+.0002789)).length};
 });
};
const coverage=boneCoverage(skin);
assert.ok(coverage.every(b=>b.escaped<=2));
console.log({topology,coverage});
const shrink=compress?await simplifyReviewSurface(skin,180000,.2,true,{fair:false,localTopologyLocks:true}):null;
if(shrink){
 const compact=surfaceTopology(shrink.positions), compactCoverage=boneCoverage(shrink.positions);
 assert.equal(compact.components,topology.components);
 assert.equal(compact.vertices-compact.edges+compact.triangles,topology.vertices-topology.edges+topology.triangles);
 assert.ok(compact.triangles<=310000);
 assert.ok(Math.abs(compact.volumeMm3/topology.volumeMm3-1)<.001);
 assert.deepEqual(compactCoverage,coverage);
 console.log(JSON.stringify({compact,errorMm:shrink.errorMm,compactCoverage,openings:nativeTransverseOpenings(skin,shrink.positions)}));
}

const sourceNormals=shade&&shrink?transferSourceNormals(skin,shrink.positions):null;
const dummy:ElbowModel={triangles:[],medial:[0,0,0],lateral:[1,0,0]};
const w=350,h=430,sidCm=110;
const full={x:0,y:0,width:w,height:h};
const settings:ElbowSettings={view:'AP',sidCm,kVp:73,mAs:25,field:full,rotation:0,flexion:0,patientX:0,patientY:0};
const geo={sidMm:sidCm*10,sourceDistanceMm:sidCm*10,tubeAngleDeg:0,detectorWidthMm:w,detectorHeightMm:h,beam:'vertical' as const,field:{x:0,y:0,width:100,height:100}};
const pgm=(path:string,rgba:Uint8ClampedArray)=>{
 const l=Buffer.alloc(w*h);for(let i=0;i<l.length;i++)l[i]=rgba[4*i];
 writeFileSync(path,Buffer.concat([Buffer.from('P5\n'+w+' '+h+'\n255\n'),l]));
};
const evidence=[];
for(const angle of compress?[0,18,-18,35,-35]:[0,18,-18]){
 const s=Math.sin(angle*Math.PI/180),c=Math.cos(angle*Math.PI/180);
 const t=(x:number,y:number,z:number,depth:number):Vec=>[x*c+y*s,z-centre,x*s-y*c+depth];
 let floor=Infinity;
 for(let i=0;i<skin.length;i+=3)floor=Math.min(floor,t(skin[i],skin[i+1],skin[i+2],0)[2]);
 const transform=(m:Float32Array)=>{
  const p=new Float32Array(m.length);
  for(let i=0;i<p.length;i+=3)p.set(t(m[i],m[i+1],m[i+2],8-floor),i);
  return p;
 };
 const candidate=transform(skin),thin=transform(raw.triangles),internal=bones.map(b=>transform(b.triangles));
 for(let i=0;i<candidate.length;i+=3)if(Math.abs(candidate[i+1])>h/2+2)
  assert.ok(Math.abs(receptorPoint([candidate[i],candidate[i+1],candidate[i+2]],geo)[1])>h/2);
 function pose(envelope:Float32Array,kind:'both'|'skin'|'bone'):PosedElbow{
  const buffers=[...internal,envelope],positions=new Float32Array(buffers.reduce((sum,p)=>sum+p.length,0)),layers=new Uint16Array(positions.length/9);
  let offset=0;
  for(let k=0;k<buffers.length;k++){positions.set(buffers[k],offset);layers.fill(k,offset/9,(offset+buffers[k].length)/9);offset+=buffers[k].length;}
  const weights=[...internal.map(()=>kind==='skin'?0:.78),kind==='bone'?0:.22];
  return {positions,layers,colours:new Float32Array(0),boneCount:internal.length,materialWeights:weights};
 }
 const small=shrink?transform(shrink.positions):null;
 if(small&&sourceNormals){
  const normals=new Float32Array(sourceNormals.length);
  // Apply just the rigid normal rotation; no patient translation.
  for(let i=0;i<sourceNormals.length;i+=3){
   const [x,y,z]=sourceNormals.subarray(i,i+3);
   normals.set([x*c+y*s,z,x*s-y*c],i);
  }
  const acquire=(anatomy:{positions:Float32Array;opticalNormals?:Float32Array})=>
   projectElbow(dummy,settings,pose(anatomy.positions,'both'),{width:w,height:h});
  const ordinary={positions:small},transferred={positions:small,opticalNormals:normals};
  const a=acquire(ordinary),b=acquire(transferred);
  assert.deepEqual(a.lineIntegral,b.lineIntegral);
  assert.deepEqual(a.radiograph,b.radiograph);
  assert.deepEqual(a.fieldMask,b.fieldMask);
  const colors=skinColors(small);
  const base=optical(small,colors),lit=optical(small,colors,normals),reference=optical(candidate,skinColors(candidate));
  assert.deepEqual(base.depth,lit.depth,'Display normals must not move the skin');
  for(let i=3;i<base.data.length;i+=4)assert.equal(base.data[i],lit.data[i],'Display normals must not change silhouettes');
  const metrics=compareOptical(base,lit,reference);
  evidence.push({angle,...metrics,acquisitionBitExact:true});console.log(evidence.at(-1));
  for(const [name,output] of [['baseline',base],['transfer',lit],['reference',reference]] as const)
   writePosition(out+'-'+angle+'-'+name+'.ppm',output);
  // Private fixture consumed by a dev-only page, never a production asset.
  const fixtures=process.env.NATIVE_REVIEW_FIXTURES;
  if(fixtures){
   mkdirSync(fixtures,{recursive:true});
   for(const [name,buffer] of [['positions',small],['normals',normals]] as const)
    writeFileSync(join(fixtures,angle+'-'+name+'.f32'),new Uint8Array(buffer.buffer));
  }
  continue;
 }
 if(small){
  for(let i=2;i<small.length;i+=3)assert.ok(small[i]>=7.9,'Compact mesh moved through the support plane');
  const rays=compareNativePelvisRays(candidate,small,geo,w,h);
  const a=projectElbow(dummy,settings,pose(candidate,'both'),{width:w,height:h});
  const b=projectElbow(dummy,settings,pose(small,'both'),{width:w,height:h});
  assert.deepEqual(a.fieldMask,b.fieldMask);
  const delta=a.lineIntegral.map((value,i)=>Math.abs(value-b.lineIntegral[i]));
  const max=delta.reduce((m,v)=>Math.max(m,v),0),mean=delta.reduce((m,v)=>m+v,0)/delta.length;
  assert.ok(max<.35&&mean<.004,'Projector deviation: '+JSON.stringify({max,mean}));
  const boneOnly=[candidate,small].map(p=>projectElbow(dummy,settings,pose(p,'bone'),{width:w,height:h}));
  assert.deepEqual(boneOnly[0].lineIntegral,boneOnly[1].lineIntegral);
  evidence.push({angle,...rays,maxAcquisitionLineDelta:max,meanAcquisitionLineDelta:mean,unchangedBoneOnly:true});
  console.log(evidence.at(-1));
  if(angle===0||angle===35){
   for(const [name,mesh,image] of [['dense',candidate,a],['compact',small,b]] as const){
    pgm(out+'-'+angle+'-'+name+'.pgm',image.radiograph);
    position(mesh,out+'-'+angle+'-'+name+'.ppm');
   }
  }
  continue;
 }
 const result=[thin,candidate].map(p=>projectElbow(dummy,settings,pose(p,'both'),{width:w,height:h}));
 const boneOnly=[thin,candidate].map(p=>projectElbow(dummy,settings,pose(p,'bone'),{width:w,height:h}));
 assert.deepEqual(result[0].fieldMask,result[1].fieldMask);
 assert.deepEqual(boneOnly[0].lineIntegral,boneOnly[1].lineIntegral,'Match the bones exactly');
 const gains:number[]=[];
 // Central patch, away from the artificial ends and outline, same detector pixels.
 for(let y=195;y<245;y++)for(let x=150;x<200;x++)gains.push(result[1].lineIntegral[y*w+x]-result[0].lineIntegral[y*w+x]);
 gains.sort((a,b)=>a-b);
 const gained=gains[gains.length/2];
 assert.ok(gained>.8,'Central soft tissue must increase attenuation at all poses: '+gained);
 if(angle===0)position(candidate,out+'-position.ppm');
 for(let j=0;j<2;j++)pgm(out+'-'+angle+'-'+j+'.pgm',result[j].radiograph);
 console.log({angle,medianTissueLineIntegralGain:gained,unchangedBoneOnly:true});
}

if(compress)writeFileSync(out+'-comparison.json',JSON.stringify(evidence,null,2)+'\n');
function skinColors(candidate:Float32Array){
 const colours=new Float32Array(candidate.length);
 for(let i=0;i<colours.length;i+=3){colours[i]=.85;colours[i+1]=.66;colours[i+2]=.53;}
 return colours;
}
function optical(candidate:Float32Array,colours:Float32Array,normals?:Float32Array){
 const eye=renderRoomSurface({positions:candidate,colours,kind:'triangles'},geo,1,0,true,undefined,normals);
 assert.deepEqual([eye.width,eye.height],[w,h]);assert.ok(eye.visible>w*h*.55);
 return eye;
}
function writePosition(file:string,eye:ReturnType<typeof optical>){
 const rgb=Buffer.alloc(w*h*3);
 for(let i=0;i<w*h;i++)for(let j=0;j<3;j++)rgb[3*i+j]=eye.data[4*i+3]?eye.data[4*i+j]:28;
 writeFileSync(file,Buffer.concat([Buffer.from('P6\n'+w+' '+h+'\n255\n'),rgb]));
}
function position(candidate:Float32Array,file:string){writePosition(file,optical(candidate,skinColors(candidate)));}
