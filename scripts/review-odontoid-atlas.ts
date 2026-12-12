// Offline geometry screening only. This script does not install a model,
// qualify a clinical pose, or change any application routes.
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {decodeRegionalMesh,type RegionalRegistration} from '../src/core/regional-mesh';
import {projectElbow,type ElbowSettings} from '../src/core/mesh-elbow';
import {receptorPoint} from '../src/core/room-surface-projection';
import {examiner} from './limb-surface-checks';
import {detectorHousing} from '../src/core/room-geometry';
import {nearestSkinInFootprint} from '../src/core/lateral-detector-contact';
import {createHash} from 'node:crypto';
import {Triangle,Vector3} from 'three';
const out=process.argv[2]??'browser-artifacts/odontoid-review',W=240,H=300,SID=1100;
await mkdir(out,{recursive:true});
const root='public/anatomy/regional/';
async function load(slug:string,y:number,z:number){
 const b=await readFile(root+slug+'.bin');
 const reg=JSON.parse(await readFile(root+slug+'.json','utf8')) as RegionalRegistration;
 const m=decodeRegionalMesh(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength) as ArrayBuffer);
 return {reg,m,offset:[0,y,z]};
}
const neck=await load('cervical-spine',1490,-22),face=await load('facial-bones',1590,0);
const outputCentre=[0,1542,-20];
const source=JSON.parse(await readFile('public/anatomy/radregistry-source/index.json','utf8')) as {nodes:Record<string,{c:number[]}>};
const tmj=['l','r'].map(side=>source.nodes['ta2-x-articular-capsule-of-temporomandibular-joint.'+side].c);
assert.ok(Math.abs(tmj[0][0]-tmj[1][0])>.09,'Bilateral TMJ source landmarks missing');
const jawPivot=tmj[0].map((v,k)=>500*(v+tmj[1][k]));
assert.ok(['ta2-1038.m','ta2-1050.m'].every(name=>neck.reg.bones.includes(name)));
assert.ok(['ta2-835.m','ta2-x-lower-medial-incisor-tooth.l','ta2-x-upper-medial-incisor-tooth.l'].every(name=>face.reg.bones.includes(name)));
const moving=(n:string)=>n==='ta2-835.m'||n.startsWith('ta2-x-lower-');
const points:number[]=[],groups:number[]=[],tissues:string[]=[];
for(const p of [neck,face]){
 const lMap=new Map<number,number>();
 for(let l=0;l<p.m.boneCount;l++){
  const n=p.reg.bones[l];
  if(p===face&&neck.reg.bones.includes(n))continue;
  lMap.set(l,tissues.length);tissues.push(n);
 }
 for(let l=0;l<p.m.layers.length;l++){
  const label=lMap.get(p.m.layers[l]);if(label===undefined)continue;
  for(let c=0;c<9;c++)points.push(p.m.positions[l*9+c]+p.offset[c%3]);groups.push(label);
 }
}
const raw=new Float32Array(points),layers=Uint16Array.from(groups);
const fixedBone=(name:string)=>neck.reg.bones.includes(name);
const skullBase='ta2-552.m';
assert.ok(tissues.includes(skullBase));
function posed(open:number,glide:number,headPitch=0,headPivot:number[]=[0,0,0],fixedLift?:number){
 const p=raw.slice(),s=Math.sin(open*Math.PI/180),c=Math.cos(open*Math.PI/180);
 const f=open/32;
 for(let i=0;i<p.length;i+=3){
  const move=moving(tissues[layers[Math.floor(i/9)]]);
  if(move){const y=p[i+1]-jawPivot[1],z=p[i+2]-jawPivot[2];
    p[i+1]=jawPivot[1]+c*y-s*z-.32*glide*f;p[i+2]=jawPivot[2]+s*y+c*z+glide*f;}
  if(headPitch&&!fixedBone(tissues[layers[Math.floor(i/9)]])){
   const h=headPitch*Math.PI/180, y=p[i+1]-headPivot[1],z=p[i+2]-headPivot[2];
   p[i+1]=headPivot[1]+Math.cos(h)*y-Math.sin(h)*z;
   p[i+2]=headPivot[2]+Math.sin(h)*y+Math.cos(h)*z;
  }
  for(let k=0;k<3;k++)p[i+k]-=outputCentre[k];
 }
 let min=Infinity;for(let i=2;i<p.length;i+=3)min=Math.min(min,p[i]);
 for(let i=2;i<p.length;i+=3)p[i]+=fixedLift??8-min;
 return p;
}
const dens=(i:number)=>{
 if(tissues[layers[i]]!=='ta2-1050.m')return false;
 const k=i*9;return [0,3,6].every(j=>Math.abs(raw[k+j])<8&&raw[k+j+1]>1538);
};
const atlasMasses=(i:number)=>{
 if(tissues[layers[i]]!=='ta2-1038.m')return false;
 const k=i*9;return [0,3,6].every(j=>Math.abs(raw[k+j])>13&&Math.abs(raw[k+j])<35&&raw[k+j+2]>-36);
};
function measure(positions:Float32Array,angle:number){
 const g={sidMm:SID,sourceDistanceMm:SID,tubeAngleDeg:angle,beam:'vertical' as const,detectorWidthMm:W,detectorHeightMm:H,field:{x:0,y:0,width:W,height:H}};
 const target=new Uint8Array(W*H),over=new Uint8Array(W*H);
 for(let i=0;i<layers.length;i++){
  const t=tissues[layers[i]];
  const mark=dens(i)?1:atlasMasses(i)?2:0;
  const o=moving(t)?1:t.startsWith('ta2-x-upper-')?2:!neck.reg.bones.includes(t)?4:0;
  if(!mark&&!o)continue;
  const p=[0,3,6].map(j=>{const [x,y]=receptorPoint([...positions.subarray(i*9+j,i*9+j+3)] as [number,number,number],g);return [W/2+x,H/2-y];});
  if(mark)assert.ok(p.every(([x,y])=>x>0&&x<W&&y>0&&y<H),'Target triangle clipped by the receptor');
  const [a,b,c]=p,det=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  if(Math.abs(det)<1e-7)continue;
  const x0=Math.max(0,Math.floor(Math.min(...p.map(v=>v[0])))),x1=Math.min(W-1,Math.ceil(Math.max(...p.map(v=>v[0]))));
  const y0=Math.max(0,Math.floor(Math.min(...p.map(v=>v[1])))),y1=Math.min(H-1,Math.ceil(Math.max(...p.map(v=>v[1]))));
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
   const u=((x+.5-a[0])*(c[1]-a[1])-(y+.5-a[1])*(c[0]-a[0]))/det,v=((b[0]-a[0])*(y+.5-a[1])-(b[1]-a[1])*(x+.5-a[0]))/det;
   if(u<0||v<0||u+v>1)continue;
   const px=y*W+x;target[px]|=mark;over[px]|=o;
  }
 }
 const summary=(label:number)=>{
  const num=(fn:(m:number)=>boolean)=>target.reduce((sum,t,i)=>sum+Number(!!(t&label)&&fn(over[i])),0);
  const n=num(()=>true);
  return {n,clear:num(m=>!m),jaw:num(m=>!!(m&1)),teeth:num(m=>!!(m&2)),skull:num(m=>!!(m&4))};
 };
 return {dens:summary(1),masses:summary(2),target,over};
}
const result=[];
for(const glide of [8,12]){
 for(const opening of [0,16,24,32]){
  const p=posed(opening,glide),results=[];
  for(let ang=-16;ang<=16;ang+=1){
   const q=measure(p,ang);
   assert.ok(q.dens.n>75&&q.masses.n>250,'Projected target disappeared');
   results.push({ang,d:q.dens,m:q.masses,score:q.dens.clear/q.dens.n+q.masses.clear/q.masses.n});

  }
  const best=[...results].sort((a,b)=>b.score-a.score)[0];
  result.push({opening,glide,best,atZero:results.find(v=>v.ang===0)!,samples:results});
 }
}
const unchanged=posed(0,8),open=posed(24,12);
for(let i=0;i<layers.length;i++){
 if(moving(tissues[layers[i]]))continue;
 for(let k=0;k<9;k++)assert.equal(unchanged[i*9+k],open[i*9+k],'Opening may not move fixed bone or change its support');
}
const maxOpen=result.filter(r=>r.opening===32);
assert.ok(maxOpen.every(r=>r.atZero.d.clear===0),'Reassess the neutral overlap if the atlas source changes');
const best=result.reduce((a,b)=>a.best.score>b.best.score?a:b);
assert.ok(best.best.d.clear<best.best.d.n&&best.best.m.clear<best.best.m.n,'Research limitation changed; review images before any promotion');
const dummy={triangles:[],medial:[0,0,0] as [number,number,number],lateral:[1,0,0] as [number,number,number]};
async function save(name:string,positions:Float32Array,angle:number){
 const settings:ElbowSettings={view:'AP',rotation:0,flexion:0,patientX:0,patientY:0,kVp:63,mAs:8,sidCm:SID/10,tubeAngleDeg:angle,field:{x:0,y:0,width:W,height:H}};
 const ray=projectElbow(dummy,settings,{positions,layers,colours:new Float32Array(positions.length),boneOnly:true},{width:W,height:H});
 assert.ok(ray.lineIntegral.some(v=>v>.15),'Blank candidate projection');
 const buf=Buffer.alloc(W*H);for(let i=0;i<buf.length;i++)buf[i]=ray.radiograph[i*4];
 await writeFile(out+'/'+name+'.pgm',Buffer.concat([Buffer.from(`P5
${W} ${H}
255
`),buf]));
}
await save('closed-neutral',unchanged,0);
await save('open-neutral',open,0);
await save('best-skeletal-pair',posed(best.opening,best.glide),best.best.ang);
await writeFile(out+'/screening.json',JSON.stringify({status:'unqualified',jawPivot,detector:{W,H,SID},target:'approximate C2 dens and paired lateral atlas regions',result},null,2)+'\n');
console.log('Best case still overlaps:',best.best);
console.log('Legacy sweep is unqualified: no motion capture, collision screen or skin/airway.');

// Keep the perpendicular beam and lock the C1/C2 geometry in receptor
// coordinates. Estimate a symmetric sagittal pivot from paired native
// occiput/atlas surface contacts instead of rotating the whole patient.
const xyz=(p:Float32Array,t:number,j:number)=>[p[t*9+j],p[t*9+j+1],p[t*9+j+2]];
function part(p:Float32Array,name:string){
 const label=tissues.indexOf(name),points:number[]=[];
 for(let t=0;t<layers.length;t++)if(layers[t]===label)for(let j=0;j<9;j++)points.push(p[t*9+j]);
 assert.ok(points.length>180);
 return Float32Array.from(points);
}
function unique(points:Float32Array,keep:(x:number,y:number,z:number)=>boolean=()=>true){
 const out:number[][]=[],seen=new Set<string>();
 for(let i=0;i<points.length;i+=3){
  const x=points[i],y=points[i+1],z=points[i+2],key=[x,y,z].join(',');
  if(keep(x,y,z)&&!seen.has(key)){out.push([x,y,z]);seen.add(key);}
 }
 return out;
}
const atlas='ta2-1038.m',axis='ta2-1050.m';
const atlasMesh=part(raw,atlas);
const triangles=Array.from({length:atlasMesh.length/9},(_,i)=>{
 const v=(k:number)=>new Vector3().fromArray(atlasMesh,i*9+k);
 return new Triangle(v(0),v(3),v(6));
});
const inferredContacts=[-1,1].map(side=>{
 const partOfContact=(x:number,y:number,z:number)=>side*x>10&&side*x<34&&y>=1545&&y<=1560&&z>-37&&z<4;
 const upper=unique(part(raw,skullBase),partOfContact);
 const c=new Vector3();
 const near=upper.map(a=>{
  let distance=Infinity,witness:number[]=[];
  const v=new Vector3().fromArray(a);
  for(const t of triangles){
   t.closestPointToPoint(v,c);
   if(!partOfContact(c.x,c.y,c.z))continue;
   const d=v.distanceToSquared(c);
   if(d<distance){distance=d;witness=c.toArray();}
  }
  return {a,b:witness,distance};
 }).sort((a,b)=>a.distance-b.distance).slice(0,6);
 assert.equal(near.length,6);
 const distances=near.map(p=>Math.sqrt(p.distance));
 assert.ok(distances.at(-1)!<8,'Inferred support has no nearby native surface: '+distances);
 return {pivot:[0,1,2].map(k=>near.reduce((s,e)=>s+(e.a[k]+e.b[k])/2,0)/near.length),distances};
});
const pairedPivots=inferredContacts.map(p=>p.pivot);
assert.ok(pairedPivots[1][0]-pairedPivots[0][0]>20&&Math.abs(pairedPivots[1][1]-pairedPivots[0][1])<4);
const headPivot=pairedPivots[0].map((v,k)=>(v+pairedPivots[1][k])/2);
let neutralMinZ=Infinity;
for(let i=2;i<raw.length;i+=3)neutralMinZ=Math.min(neutralMinZ,Math.fround(raw[i]-outputCentre[2]));
const fixedZ=8-neutralMinZ;
const nativeNeck=[atlas,axis].map(name=>{
 const vertices=part(unchanged,name);
 return {name,vertices:unique(vertices),test:examiner(vertices)};
});
const skullPoints=Array.from(layers.keys()).filter(t=>tissues[layers[t]]===skullBase);
const check=(candidate:Float32Array)=>{
 const skullShell=part(candidate,skullBase),insideSkull=examiner(skullShell);
 // Repeatable native-vertex overlap screen, not proof of collision-free
 // triangle motion. Compare to source neutral instead of asserting perfect
 // closed meshes or zero overlap in the input atlas.
 const positions=unique(skullShell);
 const count=(v:number[][],test:ReturnType<typeof examiner>)=>v.filter(([x,y,z])=>test(x,y+.000019,z+.000031)).length;
 return nativeNeck.map(n=>({bone:n.name,neckInSkull:count(n.vertices,insideSkull),skullInNeck:count(positions,n.test)}));
};
const native=check(unchanged);
const added=(candidate:ReturnType<typeof check>)=>candidate.reduce((n,v,i)=>n+Math.max(0,v.neckInSkull-native[i].neckInSkull)+Math.max(0,v.skullInNeck-native[i].skullInNeck),0);
const fixedBeam=[];
const reSeated=[];
const housing=detectorHousing({beam:'vertical',detectorWidthMm:W,detectorHeightMm:H});
const nativeTargetMask=measure(unchanged,0).target;
const jawWitnesses=['ta2-835.m','ta2-x-lower-medial-incisor-tooth.l','ta2-x-lower-first-molar-tooth.r'].map(n=>{
 const t=layers.indexOf(tissues.indexOf(n));assert.ok(t>=0);return t;
});
const edgeLengths=(p:Float32Array)=>jawWitnesses.map((t,i)=>{
 const a=xyz(p,t,0),b=xyz(p,jawWitnesses[(i+1)%jawWitnesses.length],0);
 return Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
});
const jawEdges=edgeLengths(unchanged);
for(let pitch=-30;pitch<=30;pitch+=3){
 const sk=posed(0,8,pitch,headPivot,fixedZ);
 const collision=check(sk);
 for(const opening of [0,16,24,32]){
  const candidate=posed(opening,12,pitch,headPivot,fixedZ);
  for(let t=0;t<layers.length;t++)if(fixedBone(tissues[layers[t]]))for(let j=0;j<9;j++){
   assert.equal(candidate[t*9+j],unchanged[t*9+j],'Pitch must not move the cervical target');
  }
  for(const t of skullPoints)for(const j of [0,3,6]){
   assert.deepEqual(xyz(candidate,t,j),xyz(sk,t,j),'Jaw movement must not move native skull');
  }
  assert.ok(edgeLengths(candidate).every((length,i)=>Math.abs(length-jawEdges[i])<.00025),'Jaw and lower teeth must move as one unit');
  const q=measure(candidate,0);
  assert.deepEqual(q.target,nativeTargetMask,'Screen must retain the detector target mask');
  const score=q.dens.clear/q.dens.n+q.masses.clear/q.masses.n;
  const firstInFootprint=nearestSkinInFootprint(candidate,housing);
  assert.ok(firstInFootprint,'Skeletal witness absent from the detector footprint');
  const housingClearanceMm=firstInFootprint[2]-housing.centre[2]-housing.size[2]/2;
  const addedOverlap=added(collision);
  fixedBeam.push({pitch,opening,dens:q.dens,masses:q.masses,score,collision,addedOverlap,housingClearanceMm});
  if(opening>0&&addedOverlap===0){
   // Separate any equipment artifact from anatomical occlusion. When
   // needed, translate the complete assembly as one rigid body and
   // evaluate coverage again, rather than moving skull or targets alone.
   const liftMm=Math.max(0,.25-housingClearanceMm),lifted=posed(opening,12,pitch,headPivot,fixedZ+liftMm);
   const lowest=nearestSkinInFootprint(lifted,housing);
   assert.ok(lowest&&lowest[2]-housing.centre[2]-housing.size[2]/2>=.2499);
   for(let i=2;i<candidate.length;i+=3){
    assert.equal(lifted[i-2],candidate[i-2]);
    assert.equal(lifted[i-1],candidate[i-1]);
    assert.ok(Math.abs(lifted[i]-candidate[i]-liftMm)<.00005);
   }
   const q=measure(lifted,0);
   assert.ok(q.dens.n>75&&q.masses.n>250);
   reSeated.push({pitch,opening,liftMm,dens:q.dens,masses:q.masses,score:q.dens.clear/q.dens.n+q.masses.clear/q.masses.n});
  }
 }
}
const bestAny=[...fixedBeam].sort((a,b)=>b.score-a.score)[0];
const bestScreen=[...fixedBeam].filter(p=>p.addedOverlap===0&&p.housingClearanceMm>=0).sort((a,b)=>b.score-a.score)[0];
assert.ok(bestScreen,'Neutral geometry must remain available');
assert.equal(fixedBeam.length,84);
const bestReSeated=[...reSeated].sort((a,b)=>b.score-a.score)[0];
assert.ok(bestReSeated,'Open-jaw equipment control is missing');
const fullyClear=reSeated.filter(q=>q.dens.clear===q.dens.n&&q.masses.clear===q.masses.n).length;
assert.equal(fullyClear,0,'Reassess oral patency and the source before changing assessment');
const packSha=(points:Float32Array)=>createHash('sha256').update(Buffer.from(points.buffer)).digest('hex');
await save('fixed-beam-best-sensitivity',posed(bestAny.opening,12,bestAny.pitch,headPivot,fixedZ),0);
await save('fixed-beam-best-no-added-sampled-overlap',posed(bestScreen.opening,12,bestScreen.pitch,headPivot,fixedZ),0);
await save('fixed-beam-best-reseated-open',posed(bestReSeated.opening,12,bestReSeated.pitch,headPivot,fixedZ+bestReSeated.liftMm),0);
await writeFile(out+'/head-pitch-screening.json',JSON.stringify({status:'unqualified',nativeBoneSha:packSha(raw),headPivot,inferredContacts,baselineOverlap:native,bestAny,bestScreen,bestReSeated,fullyClear,fixedBeam,reSeated},null,2)+'\n');
console.log('Fixed perpendicular beam, 84 skull-and-jaw poses. Unconstrained best:',bestAny,'No added sampled overlap and no housing penetration:',bestScreen,'Best re-seated open jaw:',bestReSeated);
