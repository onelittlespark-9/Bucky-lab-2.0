import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {POSITION_FIX_CASES,axialDirection,caseAdjustment,clampAdjustment,fixPosition,positionFixImage} from '../src/core/position-fix';
import {loadRegionalMesh,type RegionalMesh} from '../src/core/regional-mesh';
import type {MeshRegion} from '../src/core/mesh-regions';
const original=globalThis.fetch;
globalThis.fetch=async url=>new Response(new Uint8Array(readFileSync('public'+String(url))));
assert.equal(clampAdjustment('rotation',42),35);
assert.equal(clampAdjustment('axial',NaN),0);
const meshes=new Map<string,RegionalMesh>();
try{
 assert.equal(new Set(POSITION_FIX_CASES.map(c=>c.id)).size,7);
 for(const c of POSITION_FIX_CASES){
  const p=fixPosition(c),m=meshes.get(p.region)??await loadRegionalMesh(p.region as MeshRegion,p.projection);
  meshes.set(p.region,m);
  const a=caseAdjustment(c),b=caseAdjustment(c,true);
  assert.deepEqual((Object.keys(a) as (keyof typeof a)[]).filter(k=>a[k]!==b[k]),[c.control]);
  const old=positionFixImage(c,m,a),fixed=positionFixImage(c,m,b);
  const frames=[old,fixed];assert.deepEqual(old.res.fieldMask,fixed.res.fieldMask);
  for(const o of frames)assert.ok(o.res.lineIntegral.filter(v=>v>.10).length>2000);
  let changed=0;for(let i=0;i<old.res.radiograph.length;i+=4)if(Math.abs(old.res.radiograph[i]!-fixed.res.radiograph[i]!)>=8)changed++;
  assert.ok(changed>500,c.id+' must physically change the image');
  if(c.exam==='knee-lateral'&&c.id!=='knee-centring'){
   const axis=c.id==='knee-angle'?'y':'x',scale=axis==='y'?old.res.height:old.res.width;
   for(const f of frames)assert.equal(f.points.length,2);
   const split=(f:typeof old)=>Math.abs(f.points[0]![axis]-f.points[1]![axis])*scale;
   assert.ok(split(old)>8&&split(fixed)<1,c.id+' condylar edge alignment');
   if(c.id==='knee-angle')assert.deepEqual(old.posed.positions,fixed.posed.positions,'Tube tilt is not anatomy rotation');
   console.log(c.id,'sampled contour split mm',split(old).toFixed(2),'→',split(fixed).toFixed(2));
  }
  if(c.id==='knee-centring'){
   for(const f of frames)assert.deepEqual(f.points.map(p=>p.label),['Model knee joint region','Exposure field centre']);
   assert.deepEqual(old.points[1],fixed.points[1]);
   const dx=(f:typeof old)=>(f.points[0]!.x-f.points[1]!.x)*f.res.width;
   const dy=(f:typeof old)=>(f.points[0]!.y-f.points[1]!.y)*f.res.height;
   assert.ok(Math.abs(dx(old)-dx(fixed))<1e-6&&Math.abs(dx(fixed))<1);
   assert.ok(dy(old)>70&&Math.abs(dy(fixed))<1);
   const overshoot=positionFixImage(c,m,{...b,axial:75});
   assert.ok(dy(overshoot)<-40);
   for(const f of [...frames,overshoot]){
    const p=f.points[0]!;
    assert.equal(f.res.fieldMask[Math.floor(p.y*f.res.height)*f.res.width+Math.floor(p.x*f.res.width)],1);
   }
   console.log(c.id,'distance down the detector (mm)',dy(old).toFixed(2),'→',dy(fixed).toFixed(2),'→',dy(overshoot).toFixed(2));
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
}finally{globalThis.fetch=original;}
