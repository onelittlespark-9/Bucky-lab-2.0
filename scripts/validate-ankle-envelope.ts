import assert from 'node:assert/strict';
import fs from 'node:fs';
import {BoxGeometry} from 'three';
import {decodeRegionalMesh,withRegionalEnvelope,poseRegionalMesh} from '../src/core/regional-mesh';
import {buildSoftTissueEnvelope} from '../src/core/soft-tissue-envelope';
const p=fs.readFileSync('public/anatomy/regional/ankle.bin'),registration=JSON.parse(fs.readFileSync('public/anatomy/regional/ankle.json','utf8')),m=decodeRegionalMesh(p.buffer.slice(p.byteOffset,p.byteOffset+p.byteLength));
const modern=withRegionalEnvelope({...m,registration}),oldSkin=buildSoftTissueEnvelope(m.positions,m.layers,6),old={...modern,positions:Float32Array.from([...m.positions,...oldSkin]),layers:Uint16Array.from([...m.layers,...new Uint16Array(oldSkin.length/9).fill(m.structures)])};
const h=registration.hinge;
assert.ok(h,'The registered ankle must have a hinge');
assert.deepEqual(modern.positions.subarray(0,m.positions.length),m.positions,'Do not replace or modify the underlying atlas anatomy');
assert.deepEqual(modern.layers.subarray(0,m.layers.length),m.layers);
function topology(tris:Float32Array){
 const n=tris.length/9,parents=Int32Array.from({length:n},(_,i)=>i),edges=new Map<string,{face:number;directions:number;pairs:number}>();
 function root(i:number){while(i!==parents[i]){parents[i]=parents[parents[i]];i=parents[i];}return i;}
 for(let i=0;i<n;i++){
  const vertices=[0,3,6].map(k=>Array.from(tris.subarray(i*9+k,i*9+k+3),v=>Math.round(v*1e5)).join(','));
  assert.equal(new Set(vertices).size,3,'No degenerate exterior faces');
  for(let k=0;k<3;k++){
   const a=vertices[k],b=vertices[(k+1)%3],forward=a<b,key=forward?a+';'+b:b+';'+a;
   const e=edges.get(key);
   if(e){parents[root(i)]=root(e.face);e.directions+=forward?1:-1;e.pairs++;}
   else edges.set(key,{face:i,directions:forward?1:-1,pairs:1});
  }
 }
 assert.ok([...edges.values()].every(e=>e.pairs===2&&e.directions===0),'Ankle skin must have closed, consistently oriented edges');
 assert.equal(new Set(parents.map((_,i)=>root(i))).size,1,'The lower leg and foot must be one connected envelope');
 return n;
}
const triangles=topology(modern.positions.subarray(m.positions.length));
const box=new BoxGeometry(12,18,15).toNonIndexed().getAttribute('position').array;
const separated=Float32Array.from([...box,...Array.from(box,(v,i)=>i%3===0?v+40:v)]);
const gap=buildSoftTissueEnvelope(separated,Uint16Array.from({length:separated.length/9},(_,i)=>i<box.length/9?0:1),3,[20,0,0]);
for(let i=0;i<gap.length;i+=3)assert.ok(gap[i]<16||gap[i]>24,'Interpolation must not bridge separated source structures');
function containment(shell:Float32Array,bones:Float32Array){
 const bins=new Map<string,number[]>(),bin=(v:number)=>Math.floor(v/6);
 for(let i=0;i<shell.length;i+=9){
  for(let y=bin(Math.min(shell[i+1],shell[i+4],shell[i+7]));y<=bin(Math.max(shell[i+1],shell[i+4],shell[i+7]));y++)for(let z=bin(Math.min(shell[i+2],shell[i+5],shell[i+8]));z<=bin(Math.max(shell[i+2],shell[i+5],shell[i+8]));z++){const k=y+','+z,existing=bins.get(k);if(existing)existing.push(i);else bins.set(k,[i]);}
 }
 let tested=0,inside=0;
 for(let j=0;j<bones.length;j+=81){
  const x=bones[j],y=bones[j+1]+.000139181,z=bones[j+2]+.000371739;
  if(Math.abs(y-h.pivot[1])>72)continue;
  tested++;let intersections=0;
  for(const i of bins.get(bin(y)+','+bin(z))||[]){
   const ax=shell[i],ay=shell[i+1],az=shell[i+2],ux=shell[i+3]-ax,uy=shell[i+4]-ay,uz=shell[i+5]-az,vx=shell[i+6]-ax,vy=shell[i+7]-ay,vz=shell[i+8]-az;
   const det=uy*vz-uz*vy;if(Math.abs(det)<1e-9)continue;
   const q=((y-ay)*vz-(z-az)*vy)/det,r=(uy*(z-az)-uz*(y-ay))/det;
   if(q>=0&&r>=0&&q+r<=1&&ax+q*ux+r*vx>x)intersections++;
  }
  if(intersections%2)inside++;
 }
 return {tested,inside};
}
for(const v of ['AP','Mortise','Lateral'])for(const f of [-35,-15,0,25,45,60]){
 const pose=(mesh:typeof modern)=>poseRegionalMesh(mesh,'Ankle',v,0,0,0,f,h.distalLayers,h.pivot,h.axis,h.distalDirection),a=pose(old),b=pose(modern),count=m.layers.findIndex(val=>val>=m.boneCount)*9;
 const ua=containment(a.positions.subarray(m.positions.length),a.positions.subarray(0,count)),ub=containment(b.positions.subarray(m.positions.length),b.positions.subarray(0,count));
 assert.equal(ua.tested,ub.tested);
 assert.ok(ub.tested>2000);
 assert.ok(ub.inside>=ua.inside,v+' '+f+'° must not make near-joint containment worse');
 if(f===0)assert.equal(ub.inside,ub.tested,'Neutral stance must contain all sampled bone points');
 const delta=b.positions[2]-a.positions[2];
 assert.ok(Math.abs(delta)<3,'The envelope must not move the existing contact plane by more than one voxel');
 for(let i=0;i<count;i+=9){
  assert.equal(b.positions[i],a.positions[i]);assert.equal(b.positions[i+1],a.positions[i+1]);
  assert.ok(Math.abs((b.positions[i+2]-a.positions[i+2])-delta)<.0002,'Bone motion remains identical up to the common receptor-support offset');
 }
 console.log(v,f,'°',ua.inside+' → '+ub.inside+'/'+ub.tested,'bone points; depth offset',delta.toFixed(3),'mm');
}

console.log('Validated one closed ankle envelope with',triangles,'triangles across 18 view/pose combinations');
