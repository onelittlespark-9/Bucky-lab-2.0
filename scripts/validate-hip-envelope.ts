import {detectorHousing,roomTabletop} from "../src/core/room-geometry";
import {nearestSkinInFootprint} from "../src/core/lateral-detector-contact";
import {supportApHip} from "../src/core/ap-hip-support";
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {decodeRegionalMesh,poseRegionalMesh,withRegionalEnvelope,type RegionalRegistration} from '../src/core/regional-mesh';
import {projectElbow,type ElbowModel,type ElbowSettings} from '../src/core/mesh-elbow';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';
import {regionalDetectorCm} from '../src/core/detector-workspace';

const root='public/anatomy/regional/hip';
const bytes=await readFile(root+'.bin');
const registration=JSON.parse(await readFile(root+'.json','utf8')) as RegionalRegistration;
assert.equal(registration.hipMidlineX,-90,'Hip needs the sagittal plane of the packed source frame');
const source={...decodeRegionalMesh(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength) as ArrayBuffer),registration};
const muscleNames=registration.muscles.filter(n=>!registration.connective?.includes(n));
const muscles=new Set(muscleNames);
assert.ok(muscleNames.length>70);
for(const name of muscleNames.filter(n=>n.endsWith('.l'))){
 const right=name.slice(0,-1)+'r';
 assert.ok(muscles.has(right),'Missing native right counterpart: '+right);
 assert.ok(source.layers.includes(source.boneCount+registration.muscles.indexOf(right)),right+' has no geometry');
}
const mesh=withRegionalEnvelope(source),skin=mesh.positions.subarray(source.positions.length);
assert.deepEqual(mesh.positions.subarray(0,source.positions.length),source.positions,'Envelope creation must preserve source bone and muscle coordinates');
assert.ok(skin.length/9<250000,'Detailed Hip skin must stay within the triangle budget');
const indices=new Map<string,number>(),parents:number[]=[],edges=new Map<number,{faces:number,balance:number}>();
const find=(v:number):number=>{while(parents[v]!==v){parents[v]=parents[parents[v]];v=parents[v];}return v;};
function index(o:number){
 const key=[skin[o],skin[o+1],skin[o+2]].join(',');
 let i=indices.get(key);
 if(i===undefined){i=parents.length;indices.set(key,i);parents.push(i);}
 return i;
}
for(let i=0;i<skin.length;i+=9){index(i);index(i+3);index(i+6);}
let sixVolume=0;
for(let i=0;i<skin.length;i+=9){
 const [ax,ay,az,bx,by,bz,cx,cy,cz]=skin.subarray(i,i+9);
 sixVolume+=ax*(by*cz-bz*cy)+ay*(bz*cx-bx*cz)+az*(bx*cy-by*cx);
 const v=[index(i),index(i+3),index(i+6)];
 assert.ok(new Set(v).size===3,'Collapsed hip triangle');
 for(let j=0;j<3;j++){
  const a=v[j],b=v[(j+1)%3],k=Math.min(a,b)*parents.length+Math.max(a,b);
  const e=edges.get(k)??{faces:0,balance:0};e.faces++;e.balance+=a<b?1:-1;edges.set(k,e);
  parents[find(a)]=find(b);
 }
}
assert.ok(sixVolume>0,'The hip shell must be outward-facing');
assert.ok([...edges.values()].every(e=>e.faces===2&&e.balance===0),'Open or non-manifold hip skin');
assert.equal(new Set(parents.map((_,i)=>find(i))).size,1,'Isolated artificial skin sheet');
function chord(x:number,y:number){
 const hits:number[]=[];
 for(let i=0;i<skin.length;i+=9){
  const ax=skin[i],ay=skin[i+1],bx=skin[i+3]-ax,by=skin[i+4]-ay,cx=skin[i+6]-ax,cy=skin[i+7]-ay,d=bx*cy-by*cx;
  if(Math.abs(d)<1e-10)continue;
  const u=((x-ax)*cy-(y-ay)*cx)/d,v=(bx*(y-ay)-by*(x-ax))/d;
  if(u<0||v<0||u+v>1)continue;
  hits.push(skin[i+2]+u*(skin[i+5]-skin[i+2])+v*(skin[i+8]-skin[i+2]));
 }
 assert.ok(hits.length===0||hits.length===2,'Unexpected nested skin intersections');
 return hits.length?Math.abs(hits[0]-hits[1]):0;
}
for(const y of [-349.4,-319.6,-249.4,-199.6]){
 const ipsilateral=chord(.37,y),contralateral=chord(-179.63,y);
 assert.ok(ipsilateral>75&&contralateral>75,'Both thighs must contain soft tissue, not a skin-tight bone strip');
 assert.ok(Math.abs(ipsilateral-contralateral)<25,'Thigh thickness should be comparable in the native pose');
 assert.equal(chord(-89.63,y),0,'Do not bridge the genuine gap between thighs');
 console.log('Hip source at y=%s mm: thigh chords %s / %s mm; midline clear',y,ipsilateral.toFixed(1),contralateral.toFixed(1));
}
const p=RADIOGRAPHIC_POSITIONS.find(p=>p.id==='hip-ap')!;
const [width,height]=regionalDetectorCm(p).map(v=>10*v);
const settings:ElbowSettings={view:'AP',rotation:0,flexion:0,patientX:0,patientY:0,kVp:p.exposure.kVp,mAs:p.exposure.mAs,sidCm:p.exposure.sidCm,tubeAngleDeg:p.tubeAngleDeg,field:{x:0,y:0,width,height}};
const dummy:ElbowModel={triangles:[],medial:[0,0,0],lateral:[1,0,0]};
const pose=poseRegionalMesh(mesh,'Hip',p.projection,0,0,0),moved=poseRegionalMesh(mesh,'Hip',p.projection,0,27,0);
assert.ok([0,source.positions.length].every(i=>Math.abs(moved.positions[i]-pose.positions[i]-27)<.001),'Envelope and bone must share the same patient movement');
const a=projectElbow(dummy,settings,pose,{width,height});
const b=projectElbow(dummy,settings,moved,{width,height});
assert.deepEqual(a.fieldMask,b.fieldMask,'Motion should not move the detector field');
assert.ok(a.lineIntegral.filter((v,i)=>Math.abs(v-b.lineIntegral[i])>.12).length>500,'Actual hip image must follow shared patient positioning');
console.log('Hip shared skin: %s closed outward triangles; exposure follows positioning',skin.length/9);

// The contact solver must respect finite surfaces and keep the exact same
// posed tissues in the room, teaching geometry and projection.
const g={detectorWidthMm:width,detectorHeightMm:height,beam:p.beam};
const housing=detectorHousing(g),table=roomTabletop(g,false);
const supports=[housing,table];
const depths=(pose:ReturnType<typeof poseRegionalMesh>)=>supports.map(s=>{
 const q=nearestSkinInFootprint(pose.positions,s);
 return q?q[2]-(s.centre[2]+s.size[2]/2):Infinity;
});
const neutral=supportApHip(pose,p.id,g);
assert.equal(neutral.pose,pose,'Neutral hip must not move');
assert.equal(neutral.correctionMm,0);
let corrections=0;
for(const rotation of [-45,-40,-25,0,25,40,45]){
 for(const [x,y] of [[0,0],[-50,65],[50,-65],[25,0]]){
  const raw=poseRegionalMesh(mesh,'Hip',p.projection,rotation,x,y),before=depths(raw);
  const supported=supportApHip(raw,p.id,g),after=depths(supported.pose);
  const expected=Math.max(0,.25-Math.min(...before));
  assert.ok(Math.abs(supported.correctionMm-expected)<1e-5);
  assert.ok(after.every(d=>d>=.2499),`Support penetration after correction at ${rotation},${x},${y}: ${after}`);
  if(!expected){assert.equal(supported.pose,raw);continue;}
  corrections++;
  assert.equal(supported.pose.layers,raw.layers);
  assert.notEqual(supported.pose.positions,raw.positions);
  for(let i=0;i<raw.positions.length;i+=3){
   const q=supported.pose.positions,p=raw.positions;
   if(q[i]!==p[i]||q[i+1]!==p[i+1]||Math.abs(q[i+2]-p[i+2]-expected)>1e-4)throw Error('The contact correction must be a common rigid move');
  }
  if(rotation===40&&x===0){
   assert.ok(before[0]<-50,'The original rotated pose must reproduce the housing intersection');
   assert.equal(supportApHip(raw,'hip-horizontal-beam-setup',g).pose,raw);
   assert.equal(supportApHip(raw,p.id,{...g,beam:'horizontal'}).pose,raw);
   const beforeImage=projectElbow(dummy,settings,raw,{width,height});
   const afterImage=projectElbow(dummy,settings,supported.pose,{width,height});
   assert.deepEqual(beforeImage.fieldMask,afterImage.fieldMask);
   const changed=beforeImage.lineIntegral.filter((v,i)=>Math.abs(v-afterImage.lineIntegral[i])>.12).length;
   assert.ok(changed>500,'Actual primary detector rays must follow the supported patient');
   console.log('Hip +40° closest housing: %s → %s mm; %s primary samples changed',before[0].toFixed(2),after[0].toFixed(2),changed);
  }
 }
}
assert.ok(corrections>=5);

// A triangle can cross the tabletop footprint with no vertex inside it.
// The exact footprint intersection, not the deepest off-table vertex,
// sets the correction. The face cannot collide with the narrower housing.
const sideTriangle:typeof pose={...pose,positions:new Float32Array([190,-400,-70,280,40,-80,190,400,-70])};
assert.equal(nearestSkinInFootprint(sideTriangle.positions,housing),null);
const tabletopOnly=supportApHip(sideTriangle,p.id,g);
assert.ok(tabletopOnly.correctionMm>40&&tabletopOnly.correctionMm<47);
assert.ok(Math.abs(depths(tabletopOnly.pose)[1]-.25)<1e-5);
const offTable={...sideTriangle,positions:Float32Array.from(sideTriangle.positions,(value,i)=>i%3===0?value+180:value)};
assert.equal(supportApHip(offTable,p.id,g).pose,offTable);
