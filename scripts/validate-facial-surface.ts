import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {atlasTorsoDisplay,decodeRegionalMesh,poseRegionalMesh,withRegionalEnvelope,type RegionalRegistration} from '../src/core/regional-mesh';
import {buildSoftTissueEnvelope} from '../src/core/soft-tissue-envelope';
import {projectElbow,type ElbowModel,type ElbowSettings} from '../src/core/mesh-elbow';
import {renderRoomSurface,receptorPoint} from '../src/core/room-surface-projection';
import {examiner,minReceptorZ} from './limb-surface-checks';
import {replaceSkinWithSolid,surfaceTopology} from './pelvis-shared-candidate';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';
import {regionalDetectorCm} from '../src/core/detector-workspace';

const name='public/anatomy/regional/facial-bones',bytes=readFileSync(name+'.bin');
const reg=JSON.parse(readFileSync(name+'.json','utf8')) as RegionalRegistration;
assert.equal(createHash('sha256').update(bytes).digest('hex'),'c23590e4a2650d31a67ee2f3d37243335689b4eb4c7bd5eac836b0726fe5da8a');
const source={...decodeRegionalMesh(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength) as ArrayBuffer),registration:reg};
const improved=withRegionalEnvelope(source),skin=improved.positions.subarray(source.positions.length);
const oldSkin=buildSoftTissueEnvelope(source.positions,source.layers,6);
const baseline=replaceSkinWithSolid(improved,oldSkin);
const topology=surfaceTopology(skin);
assert.equal(topology.components,1);
assert.ok(topology.triangles<=220000);
assert.deepEqual(improved.positions.subarray(0,source.positions.length),source.positions);
assert.deepEqual(improved.layers.subarray(0,source.layers.length),source.layers);
const old=examiner(oldSkin),updated=examiner(skin);
const records=new Set<string>();
for(let f=0;f<source.layers.length&&source.layers[f]<source.boneCount;f++){
 for(let i=f*9;i<(f+1)*9;i+=3){
  const [x,y,z]=source.positions.subarray(i,i+3),key=[source.layers[f],x,y,z].join(',');
  if(records.has(key))continue;
  records.add(key);
  assert.ok(updated(x,y+.0001871,z+.0002789),'Exposed native skeletal feature '+key);
 }
}
assert.ok(records.size>9000&&reg.bones.filter(n=>n.includes('-tooth.')).length>=30);
console.log({topology,boneSamples:records.size});

// Continuous (not raster-pixel) silhouette ripple in source millimetres.
function outlineVariation(mesh:Float32Array,axis:0|2){
 const low=new Float32Array(141).fill(Infinity),high=new Float32Array(141).fill(-Infinity);
 for(let i=0;i<mesh.length;i+=9)for(const [a,b] of [[i,i+3],[i+3,i+6],[i+6,i]]){
  const y0=mesh[a+1]+55,y1=mesh[b+1]+55;
  if(y0===y1)continue;
  for(let row=Math.max(0,Math.ceil(Math.min(y0,y1)));row<=Math.min(140,Math.floor(Math.max(y0,y1)));row++){
   const x=mesh[a+axis]+(mesh[b+axis]-mesh[a+axis])*(row-y0)/(y1-y0);
   low[row]=Math.min(low[row],x);high[row]=Math.max(high[row],x);
  }
 }
 const steps=[low,high].flatMap(side=>Array.from(side.subarray(1,-1),(v,i)=>Math.abs(side[i]+side[i+2]-2*v))).sort((a,b)=>a-b);
 assert.ok(steps.every(Number.isFinite));
 return steps[Math.floor(.95*steps.length)];
}
for(const axis of [0,2] as const){
 const a=outlineVariation(oldSkin,axis),b=outlineVariation(skin,axis);
 console.log({axis,oldSilhouetteP95:a,newSilhouetteP95:b});
 assert.ok(b<a*.75);
}

function area(label:string,xx:number[],yy:number[],zz:number[]){
 let oldAir=0,newAir=0,lost=0;
 for(let x=xx[0]+.371;x<=xx[1];x+=1)for(let y=yy[0]+.731;y<=yy[1];y+=1)for(let z=zz[0]+.431;z<=zz[1];z+=1){
  const a=old(x,y,z),b=updated(x,y,z);
  oldAir+=+!a;newAir+=+!b;lost+=+(!a&&b);
 }
 console.log({label,oldAir,newAir,lost});
 return {oldAir,newAir,lost};
}
for(const side of [-1,1]){
 const bilateral=(a:number,b:number)=>side<0?[-b,-a]:[a,b];
 // Fixed 1mm occupancy prisms in the registered midface frame, not
 // segmentation of the full sinuses or the nasal and oral pathways.
 const orbit=area('Orbital margin '+side,bilateral(17,39),[11,29],[64,87]);
 assert.ok(orbit.oldAir>=300&&orbit.newAir>=orbit.oldAir&&orbit.lost<=orbit.oldAir*.03);
 const nasal=area('Nasal entrance '+side,bilateral(3,10),[-30,-9],[68,96]);
 assert.ok(nasal.oldAir===0&&nasal.newAir>400);
 const oral=area('Mouth edge '+side,bilateral(6,22),[-52,-39],[72,95]);
 assert.ok(oral.oldAir>=80&&oral.newAir>=oral.oldAir&&oral.lost===0);
}

const dummy:ElbowModel={triangles:[],medial:[0,0,0],lateral:[1,0,0]};
for(const p of RADIOGRAPHIC_POSITIONS.filter(p=>p.region==='Facial bones')){
 const [w,h]=regionalDetectorCm(p).map(v=>v*10),sidMm=p.exposure.sidCm*10;
 const field={x:0,y:0,width:w,height:h};
 const geometry={beam:p.beam,tubeAngleDeg:p.tubeAngleDeg,sidMm,sourceDistanceMm:sidMm,detectorWidthMm:w,detectorHeightMm:h,field:{x:0,y:0,width:100,height:100}};
 const settings:ElbowSettings={view:'AP',rotation:0,flexion:0,patientX:0,patientY:0,sidCm:p.exposure.sidCm,kVp:p.exposure.kVp,mAs:p.exposure.mAs,field,tubeAngleDeg:p.tubeAngleDeg};
 let first:Float32Array|undefined;
 for(const [pitch,yaw] of [[45,0],[25,0],[45,12],[45,-12]]){
  const make=(model:typeof improved)=>poseRegionalMesh(model,'Facial bones',p.projection,yaw,0,0,0,[],undefined,undefined,undefined,pitch);
  const a=make(baseline),b=make(improved);
  const A=atlasTorsoDisplay(a,baseline.registration!,true,1),B=atlasTorsoDisplay(b,improved.registration!,true,1);
  assert.equal(B.positions.length,0);
  assert.deepEqual(B.skin.positions,b.positions.subarray(source.positions.length));
  assert.ok(minReceptorZ(B.skin.positions,w,h)>=.25);
  // Same source skeletal pose, with one common support offset when the
  // new physical skin touches a different part of the receptor.
  const depthShift=b.positions[2]-a.positions[2];
  for(let i=0;i<source.positions.length;i++){
   assert.ok(Math.abs(b.positions[i]-a.positions[i]-(i%3===2?depthShift:0))<.00006);
  }
  const result=[a,b].map(g=>projectElbow(dummy,settings,g,{width:w,height:h}));
  assert.deepEqual(result[0].fieldMask,result[1].fieldMask);
  const changed=result[0].lineIntegral.filter((v,i)=>Math.abs(v-result[1].lineIntegral[i])>.02).length;
  assert.ok(changed>400);
  if(pitch===45&&yaw===0)first=result[1].lineIntegral;
  if(pitch===25)assert.ok(result[1].lineIntegral.filter((v,i)=>Math.abs(v-first![i])>.1).length>800);
  const eyes=[A,B].map(g=>renderRoomSurface(g,geometry));
  assert.ok(eyes.every(g=>g.visible>w*h*.35));
  let rimCount=0;
  for(let t=0;t<b.layers.length&&b.layers[t]<b.boneCount!;t++)if(/ta2-(756|818)\./.test(reg.bones[b.layers[t]])){
   const v=Array.from(b.positions.subarray(t*9,t*9+3)) as [number,number,number];
   const q=receptorPoint(v,geometry);
   assert.ok(Math.abs(q[0])<w/2&&Math.abs(q[1])<h/2);
   rimCount++;
  }
  assert.ok(rimCount>200);
  console.log({projection:p.id,pitch,yaw,depthShift,changed,orbitAndMaxillaTriangleSamples:rimCount,visible:eyes.map(x=>x.visible)});
 }
}
