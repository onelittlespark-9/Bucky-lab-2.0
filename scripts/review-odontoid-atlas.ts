// Offline geometry screening only. This script does not install a model,
// qualify a clinical pose, or change any application routes.
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {decodeRegionalMesh,type RegionalRegistration} from '../src/core/regional-mesh';
import {projectElbow,type ElbowSettings} from '../src/core/mesh-elbow';
import {receptorPoint} from '../src/core/room-surface-projection';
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
function posed(open:number,glide:number){
 const p=raw.slice(),s=Math.sin(open*Math.PI/180),c=Math.cos(open*Math.PI/180);
 const f=open/32;
 for(let i=0;i<p.length;i+=3){
  const move=moving(tissues[layers[Math.floor(i/9)]]);
  if(move){const y=p[i+1]-jawPivot[1],z=p[i+2]-jawPivot[2];
    p[i+1]=jawPivot[1]+c*y-s*z-.32*glide*f;p[i+2]=jawPivot[2]+s*y+c*z+glide*f;}
  for(let k=0;k<3;k++)p[i+k]-=outputCentre[k];
 }
 let min=Infinity;for(let i=2;i<p.length;i+=3)min=Math.min(min,p[i]);
 for(let i=2;i<p.length;i+=3)p[i]+=8-min;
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
console.log('Unqualified: no motion capture, collision screen or skin/airway; no production integration.');
