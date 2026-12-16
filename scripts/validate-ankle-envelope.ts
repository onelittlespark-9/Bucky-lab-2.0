import {createHash} from 'node:crypto';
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

// A fixed source-frame checksum protects the lower ankle, heel and toes from
// calf smoothing. It covers complete faces at least 6 mm below the blend.
const skin=modern.positions.subarray(m.positions.length);
const distal:number[]=[];
for(let i=0;i<skin.length;i+=9)
 if(Math.max(skin[i+1],skin[i+4],skin[i+7])<h.pivot[1]+40)
  for(let k=0;k<9;k++)distal.push(skin[i+k]);
const bytes=Buffer.alloc(distal.length*4);
distal.forEach((v,i)=>bytes.writeFloatLE(v,i*4));
assert.equal(distal.length/9,30846);
assert.equal(createHash('sha256').update(bytes).digest('hex'),'c644144bdb2c640b6e789696d42617f324fe753f890eea3c27c62c097758c0e0');

for(const [view,limit,minWidth,maxWidth] of [
 ['AP',.047,68,93],['Mortise',.045,66,88],['Lateral',.047,70,93],
] as const){
 const {positions}=poseRegionalMesh(modern,'Ankle',view,0,0,0,0,h.distalLayers,h.pivot,h.axis,h.distalDirection);
 const start=Math.ceil(h.pivot[1]+57),last=Math.floor(h.pivot[1]+133);
 const lo=Array<number>(last-start+1).fill(Infinity),hi=lo.map(()=>-Infinity);
 // Intersect the triangle edges with 1 mm cross-sections. Curvature noise
 // should fall without erasing the width of the existing calf silhouette.
 for(let i=m.positions.length;i<positions.length;i+=9)for(let k=0;k<9;k+=3){
  const a=i+k,b=i+(k+3)%9,x=positions[a],y=positions[a+1],dy=positions[b+1]-y;
  if(!dy)continue;
  for(let row=Math.max(start,Math.ceil(Math.min(y,y+dy)));row<=Math.min(last,Math.floor(Math.max(y,y+dy)));row++){
   const q=x+(positions[b]-x)*(row-y)/dy,j=row-start;
   lo[j]=Math.min(lo[j],q);hi[j]=Math.max(hi[j],q);
  }
 }
 const widths=hi.map((x,i)=>x-lo[i]);
 assert.ok(widths.every(w=>w>=minWidth&&w<=maxWidth));
 const noise=Math.sqrt([lo,hi].reduce((sum,r)=>sum+r.slice(1,-1).reduce((acc,x,j)=>acc+(r[j]-2*x+r[j+2])**2,0),0)/(2*(lo.length-2)));
 assert.ok(noise<limit,view+' calf contour has visible high-frequency stepping');
 console.log(view,'calf contour RMS',noise,'mm');
}
