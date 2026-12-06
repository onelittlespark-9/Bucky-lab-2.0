// Tests an educational skin surface, not knee kinematics or clinical image quality.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {decodeRegionalMesh,poseRegionalMesh,withRegionalEnvelope,type RegionalRegistration,type RegionalMesh} from '../src/core/regional-mesh';
import {buildSoftTissueEnvelope} from '../src/core/soft-tissue-envelope';
import {projectElbow} from '../src/core/mesh-elbow';
import {surfaceTopology} from './pelvis-shared-candidate';
import {BoxGeometry} from 'three';

const raw=await readFile('public/anatomy/regional/knee.bin');
const registration=JSON.parse(await readFile('public/anatomy/regional/knee.json','utf8')) as RegionalRegistration;
const mesh={...decodeRegionalMesh(Uint8Array.from(raw).buffer),registration},hinge=registration.hinge!;
const oldSkin=buildSoftTissueEnvelope(mesh.positions,mesh.layers,6);
const candidate=withRegionalEnvelope(mesh);
const baseline={...candidate,positions:Float32Array.from([...mesh.positions,...oldSkin]),layers:Uint16Array.from([...mesh.layers,...new Uint16Array(oldSkin.length/9).fill(mesh.structures)])};
const baselineOnly=process.argv.includes('--baseline');
const skin=candidate.positions.subarray(mesh.positions.length);
if(!baselineOnly){
 const box=new BoxGeometry(12,18,15).toNonIndexed().getAttribute('position').array;
 const separated=Float32Array.from([...box,...Array.from(box,(v,i)=>i%3===0?v+50:v)]);
 const shell=buildSoftTissueEnvelope(separated,Uint16Array.from({length:separated.length/9},(_,i)=>i<box.length/9?0:1),6,undefined,{kneeBoneLayers:2});
 assert.equal(surfaceTopology(shell).components,2,'Do not fuse separated source components');
 for(let i=0;i<shell.length;i+=3)assert.ok(shell[i]<18||shell[i]>32,'Keep separated air outside the envelope');
 const topology=surfaceTopology(skin);
 assert.equal(topology.components,1);
 console.log('Closed knee topology',topology);
}
assert.deepEqual(candidate.positions.subarray(0,mesh.positions.length),mesh.positions);
assert.deepEqual(candidate.layers.subarray(0,mesh.layers.length),mesh.layers);

// Exact orthographic contour intersections, then 1 mm row-wise depth
// derivatives in the visible joint neighbourhood, without cap geometry.
function shape(tris:Float32Array){
 const lo=new Float64Array(141).fill(Infinity),hi=new Float64Array(141).fill(-Infinity);
 for(let i=0;i<tris.length;i+=9)for(const [a,b] of [[i,i+3],[i+3,i+6],[i+6,i]]){
  const y0=tris[a+1]+70,y1=tris[b+1]+70;
  if(y0===y1)continue;
  for(let y=Math.max(0,Math.ceil(Math.min(y0,y1)));y<=Math.min(140,Math.floor(Math.max(y0,y1)));y++){
   const x=tris[a]+(tris[b]-tris[a])*(y-y0)/(y1-y0);
   lo[y]=Math.min(lo[y],x);hi[y]=Math.max(hi[y],x);
  }
 }
 assert.ok(hi.every(Number.isFinite)&&lo.every(Number.isFinite));
 const ripple=(row:Float64Array)=>Array.from(row.subarray(1,-1),(x,i)=>Math.abs(row[i]+row[i+2]-2*x));
 const deviations=[...ripple(lo),...ripple(hi)].sort((a,b)=>a-b);
 return {lo,hi,p95:deviations[Math.floor(.95*deviations.length)],area:hi.reduce((a,b,i)=>a+b-lo[i],0)};
}

function insideSamples(shell:Float32Array,bones:Float32Array){
 const bin=(v:number)=>Math.floor(v/8),table=new Map<string,number[]>();
 for(let i=0;i<shell.length;i+=9){
  const q=[shell[i+1],shell[i+4],shell[i+7]],r=[shell[i+2],shell[i+5],shell[i+8]];
  for(let y=bin(Math.min(...q));y<=bin(Math.max(...q));y++)for(let z=bin(Math.min(...r));z<=bin(Math.max(...r));z++){
   const key=y+','+z;let bucket=table.get(key);if(!bucket){bucket=[];table.set(key,bucket);}bucket.push(i);
  }
 }
 let inside=0,count=0;
 for(let j=0;j<bones.length;j+=21){
  const x=bones[j],y=bones[j+1]+.000139181,z=bones[j+2]+.000371739;
  if(Math.abs(y)>90)continue;
  let hits=0;count++;
  for(const i of table.get(bin(y)+','+bin(z))??[]){
   const ax=shell[i],ay=shell[i+1],az=shell[i+2],uy=shell[i+4]-ay,uz=shell[i+5]-az,vy=shell[i+7]-ay,vz=shell[i+8]-az;
   const d=uy*vz-uz*vy;if(Math.abs(d)<1e-9)continue;
   const u=((y-ay)*vz-(z-az)*vy)/d,v=(uy*(z-az)-uz*(y-ay))/d;
   if(u>=0&&v>=0&&u+v<=1&&ax+(shell[i+3]-ax)*u+(shell[i+6]-ax)*v>x)hits++;
  }
  inside+=hits%2;
 }
 return {inside,count};
}
const count=mesh.layers.findIndex(l=>l>=mesh.boneCount)*9;
const controls={width:240,height:300};
const model={triangles:[],medial:[0,0,0] as [number,number,number],lateral:[1,0,0] as [number,number,number]};
const projected=(p:ReturnType<typeof poseRegionalMesh>)=>projectElbow(model,{view:'AP',flexion:0,rotation:0,patientX:0,patientY:0,sidCm:110,kVp:63,mAs:4,field:{x:0,y:0,...controls},detector:{grid:false,seed:2,scatterStrength:.08}},p,controls);
const checksum=(data:Uint8ClampedArray)=>createHash('sha256').update(data).digest('hex');
let neutralLateral='';
for(const view of ['AP','Lateral'])for(const angle of (view==='AP'?[0]:[0,15,25,30,55,90,110])){
 const pose=(m:RegionalMesh)=>poseRegionalMesh(m,'Knee',view,0,0,0,angle,hinge.distalLayers,hinge.pivot,hinge.axis,hinge.distalDirection);
 const a=pose(baseline),b=pose(candidate),first=shape(a.positions.subarray(mesh.positions.length)),second=shape(b.positions.subarray(mesh.positions.length));
 const before=insideSamples(a.positions.subarray(mesh.positions.length),a.positions.subarray(0,count)),after=insideSamples(b.positions.subarray(mesh.positions.length),b.positions.subarray(0,count));
 const estimate={view,angle,p95:[first.p95,second.p95],areaRatio:second.area/first.area,before,after,supportShiftMm:b.positions[2]-a.positions[2]};
 console.log(estimate);

 if(baselineOnly)continue;
 assert.ok(second.p95<first.p95*(view==='AP'?.85:.25),'Actual contour must lose grid ripple, not just change shading');
 assert.ok(second.area/first.area>.96&&second.area/first.area<1.04,'Do not shrink/swell away the source silhouette');
 assert.equal(before.count,after.count);
 assert.ok(after.count>4000&&after.inside>=before.inside);
 if(angle<=90)assert.equal(after.inside,after.count);
 // Shape correction may change the shared receptor stand-off slightly,
 // but never the underlying hinge or relative bone positions.
 const shift=estimate.supportShiftMm;
 assert.ok(Math.abs(shift)<2);
 for(let i=0;i<count;i++){
  if(i%3===2)assert.ok(Math.abs((b.positions[i]-a.positions[i])-shift)<.00015);
  else assert.equal(b.positions[i],a.positions[i]);
 }
 const deviation=Array.from(first.hi,(x,i)=>Math.max(Math.abs(x-second.hi[i]),Math.abs(first.lo[i]-second.lo[i]))).sort((a,b)=>a-b);
 if(angle<=30){
  console.log('Silhouette movement mm',deviation[Math.floor(.95*deviation.length)],deviation.at(-1));
  assert.ok(deviation[Math.floor(.95*deviation.length)]<5,'The central silhouette must stay close to the source-derived baseline');
  assert.ok(deviation.at(-1)!<6);
 }
 if(view==='Lateral'&&angle===25){
  // The existing side contour includes an indentation at the flexed
  // posterior knee. Smooth the grid steps without filling the crease.
  const dip=(x:Float64Array)=>Math.min(x[90],x[130])-x[110];
  assert.ok(dip(first.hi)>5&&dip(second.hi)>2);
 }
 if(view==='AP'||angle===0||angle===25){
  const prior=projected(a),now=projected(b);
  assert.deepEqual(prior.fieldMask,now.fieldMask);
  assert.ok(now.lineIntegral.filter(v=>v>.15).length>9000);
  assert.notEqual(checksum(prior.radiograph),checksum(now.radiograph),'Skin changes attenuation, not merely the room');
  if(view==='Lateral'&&angle===0)neutralLateral=checksum(now.radiograph);
  if(view==='Lateral'&&angle===25)assert.notEqual(checksum(now.radiograph),neutralLateral,'Actual exposure follows flexion');
 }
}
for(const [region,slug] of [['Ankle','ankle'],['Tibia/fibula','tibia-fibula']] as const){
 const data=await readFile('public/anatomy/regional/'+slug+'.bin'),reg=JSON.parse(await readFile('public/anatomy/regional/'+slug+'.json','utf8')) as RegionalRegistration,m=withRegionalEnvelope({...decodeRegionalMesh(Uint8Array.from(data).buffer),registration:reg}),h=reg.hinge;
 const hash=checksum(projected(poseRegionalMesh(m,region,'Lateral',0,0,0,0,h?.distalLayers,h?.pivot,h?.axis,h?.distalDirection)).radiograph);
 const previous=slug==='ankle'?'3559457e5576e87d6b4d6dcab18f9c322a7d352302f1556d0d95df6cb15f73df':'46533733ae164085f8cad2edf46d02418f8d7515e72dec09d3079bf0bdebd0e5';
 assert.equal(hash,previous,'Neighbouring control must remain unchanged');
 console.log(slug,hash);
}
