import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {POSITION_FIX_CASES,axialDirection,caseAdjustment,clampAdjustment,fixPosition,positionFixImage} from '../src/core/position-fix';
import {loadRegionalMesh,poseRegionalMesh,type RegionalMesh} from '../src/core/regional-mesh';
import type {MeshRegion} from '../src/core/mesh-regions';
import {nearestSkinInFootprint} from '../src/core/lateral-detector-contact';
import {detectorHousing,roomTabletop} from '../src/core/room-geometry';
import {supportMeshOnTable} from '../src/core/mesh-table-support';
import {projectElbow,type ElbowModel} from '../src/core/mesh-elbow';
const original=globalThis.fetch;
globalThis.fetch=async url=>new Response(new Uint8Array(readFileSync('public'+String(url))));
assert.equal(clampAdjustment('rotation',42),35);
assert.equal(clampAdjustment('axial',NaN),0);
const meshes=new Map<string,RegionalMesh>();
try{
 assert.equal(new Set(POSITION_FIX_CASES.map(c=>c.id)).size,6);
 for(const c of POSITION_FIX_CASES){
  const p=fixPosition(c),m=meshes.get(p.region)??await loadRegionalMesh(p.region as MeshRegion,p.projection);
  meshes.set(p.region,m);
  const a=caseAdjustment(c),b=caseAdjustment(c,true);
  assert.deepEqual((Object.keys(a) as (keyof typeof a)[]).filter(k=>a[k]!==b[k]),[c.control]);
  const old=positionFixImage(c,m,a),fixed=positionFixImage(c,m,b);
  const frames=[old,fixed];assert.deepEqual(old.res.fieldMask,fixed.res.fieldMask);
  for(const o of frames){
   assert.equal(o.tableSupportMm,0,'Keep the existing start and worked geometry');
   assert.ok(o.res.lineIntegral.filter(v=>v>.10).length>2000);
  }
  let changed=0;for(let i=0;i<old.res.radiograph.length;i+=4)if(Math.abs(old.res.radiograph[i]!-fixed.res.radiograph[i]!)>=8)changed++;
  assert.ok(changed>500,c.id+' must physically change the image');
  if(c.exam==='knee-lateral'){
   const axis=c.id==='knee-angle'?'y':'x',scale=axis==='y'?old.res.height:old.res.width;
   for(const f of frames)assert.equal(f.points.length,2);
   const split=(f:typeof old)=>Math.abs(f.points[0]![axis]-f.points[1]![axis])*scale;
   assert.ok(split(old)>8&&split(fixed)<1,c.id+' condylar edge alignment');
   if(c.id==='knee-angle')assert.deepEqual(old.posed.positions,fixed.posed.positions,'Tube tilt is not anatomy rotation');
   console.log(c.id,'sampled contour split mm',split(old).toFixed(2),'→',split(fixed).toFixed(2));
  }
  if(c.id==='wrist-centring'){
   for(const f of frames)assert.deepEqual(f.points.map(x=>x.label),['Model midcarpal region','Exposure field centre']);
   assert.deepEqual(old.points[1],fixed.points[1]);
   const target=(f:typeof old)=>f.points[1]!;
   const landmark=(f:typeof old)=>f.points[0]!;
   const dx=(f:typeof old)=>(landmark(f).x-target(f).x)*f.res.width;
   const dy=(f:typeof old)=>(landmark(f).y-target(f).y)*f.res.height;
   const distance=(f:typeof old)=>Math.hypot(dx(f),dy(f));
   for(const f of frames)assert.ok(f.res.fieldMask[Math.floor(landmark(f).y*f.res.height)*f.res.width+Math.floor(landmark(f).x*f.res.width)]);
   assert.ok(distance(old)>55&&distance(fixed)<12);
   assert.ok(dy(old)-dy(fixed)>63&&Math.abs(dx(old)-dx(fixed))<1e-4);
   const opposite=positionFixImage(c,m,{...b,axial:-a.axial});
   assert.ok(dy(old)>0&&dy(opposite)<0,'Wrong-direction correction can put the landmark on the opposite side of the beam');
   console.log(c.id,'midcarpal offset mm',distance(old).toFixed(2),'→',distance(fixed).toFixed(2));
  }else if(c.exam!=='knee-lateral'){
   assert.deepEqual(old.points,[]);
   assert.deepEqual(fixed.points,[]);
  }
  if(c.control==='across'||c.control==='axial'){
   const k=c.control==='across'?0:1,d=(a[c.control]-b[c.control])*(k===1?axialDirection(p.region):1);
   assert.ok(old.posed.positions.every((n,i)=>Math.abs((n-fixed.posed.positions[i]!)-(i%3===k?d:0))<.00015));
  }
  console.log(c.id,changed,'changed detector samples');
 }
 // Reproduce poses available in the lesson that the live Radiography
 // table already corrects. Check finite contact separately from the DRR.
 for(const [id,rotation,axial,flexion] of [['knee-rotation',30,-75,25],['wrist-centring',-32,-75,0]] as const){
  const c=POSITION_FIX_CASES.find(x=>x.id===id)!,p=fixPosition(c),m=meshes.get(p.region)!;
  const a={...caseAdjustment(c),rotation,axial},hinge=m.registration?.hinge,y=axial*axialDirection(p.region);
  const input=poseRegionalMesh(m,p.region as MeshRegion,p.projection,a.rotation,a.across,y,flexion,hinge?.distalLayers,hinge?.pivot,hinge?.axis,hinge?.distalDirection);
  const frame=positionFixImage(c,m,a),{width:w,height:h}=frame.res;
  const g={beam:p.beam,detectorWidthMm:w,detectorHeightMm:h};
  const boxes=[detectorHousing(g),roomTabletop(g,false)];
  const gap=(pose:typeof input)=>Math.min(...boxes.map(b=>(nearestSkinInFootprint(pose.positions,b)?.[2]??Infinity)-(b.centre[2]+b.size[2]/2)));
  const before=gap(input),after=gap(frame.posed);
  assert.ok(before<-4.8,'Problem must reproduce at an available adjustment');
  assert.ok(Math.abs(after-.25)<.001,`${id}: rehearsal still intersects the equipment: ${after.toFixed(3)} mm`);
  const room=supportMeshOnTable(input,g);
  assert.equal(frame.tableSupportMm,room.correctionMm);
  assert.deepEqual(frame.posed.positions,room.pose.positions,'Use the actual Radiography room pose without x/y or joint changes');
  const dummy:ElbowModel={triangles:[],medial:[0,0,0],lateral:[1,0,0]};
  const settings={view:'AP' as const,rotation,flexion,patientX:a.across,patientY:y,tubeAngleDeg:a.angle,sidCm:p.exposure.sidCm,kVp:p.exposure.kVp,mAs:p.exposure.mAs,
   detector:{grid:!!p.exposure.grid,seed:73,quantumNoise:false,scatterStrength:.08},field:{x:Math.round(w*.12),y:Math.round(h*.08),width:Math.round(w*.76),height:Math.round(h*.84)}};
  const untouched=projectElbow(dummy,settings,input,{width:w,height:h}),matched=projectElbow(dummy,settings,room.pose,{width:w,height:h});
  assert.deepEqual(frame.res.fieldMask,untouched.fieldMask);
  assert.deepEqual(frame.res.lineIntegral,matched.lineIntegral);
  const changed=frame.res.lineIntegral.filter((v,i)=>Math.abs(v-untouched.lineIntegral[i]!)>.01).length;
  assert.ok(changed>200);
  console.log(id,'unseated to supported clearance mm',before.toFixed(3),'→',after.toFixed(3),'correction',room.correctionMm.toFixed(3),'changed primary paths',changed);
 }
}finally{globalThis.fetch=original;}
