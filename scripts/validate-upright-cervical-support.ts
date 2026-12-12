import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {abdomenRayPose,loadAbdomenDensity,projectAbdomenDensity,type AbdomenPose} from '../src/core/abdomen-density';
import {nearestSkinInFootprint} from '../src/core/lateral-detector-contact';
import {poseRegionalMesh} from '../src/core/regional-mesh';
import {nearestDensityDepth,supportUprightCervicalLateral,supportRigidLateralSpine} from '../src/core/rigid-spine-support';
import {detectorHousing,roomSupportStand,roomTabletop} from '../src/core/room-geometry';

const g={detectorWidthMm:240,detectorHeightMm:300,beam:'horizontal' as const};
const blocks=[detectorHousing(g),roomTabletop(g,true),roomSupportStand(g)];
const gap=(points:Float32Array,box:typeof blocks[number])=>(nearestSkinInFootprint(points,box)?.[2]??Infinity)-(box.centre[2]+box.size[2]/2);
// Independently scan all non-air source samples and their interpolation
// neighbourhood rather than using the production cache's row extrema.
function bruteDepth(p:AbdomenPose){
 const {hu,dimensions:[nx,ny,nz],spacingMm:[sx,sy],centre:[cx,cy]}=p.density;
 const a=-sx*p.sin,b=sy*p.cos;
 let min=Infinity;
 for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
  if(hu[(z*ny+y)*nx+x]<=-950)continue;
  const nearX=a>=0?Math.max(-.5,x-1):Math.min(nx-.5,x+1);
  const nearY=b>=0?Math.max(-.5,y-1):Math.min(ny-.5,y+1);
  min=Math.min(min,p.z+a*(nearX-cx)+b*(nearY-cy));
 }
 return min;
}
const fetch0=globalThis.fetch;
globalThis.fetch=async url=>new Response(new Uint8Array(readFileSync('public'+String(url))));
try{
 const mesh=await loadAbdomenDensity('Cervical spine');
 assert.ok(mesh.densityRoomSkin&&mesh.densityRoomContext);
 const tests=[];
 for(const rotation of [-45,-25,0,18,45])
  for(const x of [-100,0,100])
   for(const y of [-100,0,100])tests.push({rotation,x,y});
 tests.push({rotation:18,x:42,y:64});
 for(const {rotation,x,y} of tests){
  const raw=poseRegionalMesh(mesh,'Cervical spine','Lateral erect',rotation,x,y);
  const {pose,correctionMm}=supportUprightCervicalLateral(raw,g),a=raw.abdomenPose!,b=pose.abdomenPose!;
  assert.equal(b.density,a.density);
  assert.equal(pose.layers,raw.layers);
  assert.equal(pose.colours,raw.colours);
  assert.deepEqual([b.x,b.y,b.cos,b.sin],[a.x,a.y,a.cos,a.sin]);
  assert.ok(Math.abs(b.z-a.z-correctionMm)<1e-8);
  assert.ok(nearestDensityDepth(b)>.99999);
  const pairBuffers=[[raw.positions,pose.positions],[raw.densityRoomSkin!,pose.densityRoomSkin!],[raw.densityRoomContext!,pose.densityRoomContext!]];
  for(const [before,after] of pairBuffers){
   assert.equal(before.length,after.length);
   for(let k=0;k<before.length;k+=3){
    assert.equal(after[k],before[k]);assert.equal(after[k+1],before[k+1]);
    assert.ok(Math.abs(after[k+2]-before[k+2]-correctionMm)<.00012);
   }
  }
  for(const shell of [pose.densityRoomSkin!,pose.densityRoomContext!])
   for(const block of blocks)assert.ok(gap(shell,block)>=.9999);
  assert.ok(supportUprightCervicalLateral(pose,g).correctionMm<.00003,'No drift on a second application');
  assert.equal(supportRigidLateralSpine(raw,g).pose,raw,'Do not apply the tabletop route to the upright case');
  if((!rotation&&!x&&!y)||(rotation===18&&x===42&&y===64)){
   assert.ok(Math.abs(nearestDensityDepth(a)-bruteDepth(a))<1e-8);
   assert.ok(Math.abs(nearestDensityDepth(b)-bruteDepth(b))<1e-8);
   const initial=gap(raw.densityRoomContext!,blocks[0]),fixed=gap(pose.densityRoomContext!,blocks[0]);
   assert.ok(initial < -100 && fixed>=1.0);
   const sid=1800,w=240,h=300,field={x:10,y:15,width:220,height:270};
   const settings={view:'AP' as const,flexion:0,rotation,patientX:x,patientY:y,kVp:70,mAs:12.5,sidCm:sid/10,tubeAngleDeg:0,field,detector:{grid:false,seed:2,quantumNoise:false}};
   const before=projectAbdomenDensity(a,settings,w,h),after=projectAbdomenDensity(b,settings,w,h);
   assert.deepEqual(before.fieldMask,after.fieldMask);
   let changed=0,added=0,oldRegion=0,newRegion=0;
   for(let i=0;i<before.lineIntegral.length;i++){
    const f=before.lineIntegral[i],t=after.lineIntegral[i],cx=i%w,cy=Math.floor(i/w);
    if(Math.abs(f-t)>.25)changed++;
    if(f<.05&&t>.05)added++;
    if(cx>=90&&cx<150&&cy>=100&&cy<200){oldRegion+=f/6000;newRegion+=t/6000;}
   }
   assert.ok(changed>8000&&newRegion>oldRegion);
   const from=abdomenRayPose(a,20,-10,sid,0),to=abdomenRayPose(b,20,-10,sid,0);
   const [sx,sy]=a.density.spacingMm;
   assert.ok(Math.abs(to.a[0]-from.a[0]-a.sin*correctionMm/sx)<1e-8);
   assert.ok(Math.abs(to.a[1]-from.a[1]+a.cos*correctionMm/sy)<1e-8);
   assert.equal(to.a[2],from.a[2]);
   console.log({rotation,x,y,initial,fixed,correctionMm,changed,added,oldRegion,newRegion});
  }
 }
 const partial=poseRegionalMesh({...mesh,densityRoomContext:undefined},'Cervical spine','Lateral erect',0,0,0);
 const partialFixed=supportUprightCervicalLateral(partial,g);
 assert.equal(partialFixed.pose.densityRoomContext,undefined);
 assert.ok(nearestDensityDepth(partialFixed.pose.abdomenPose!)>.99999);
 assert.ok(gap(partialFixed.pose.densityRoomSkin!,blocks[0])>=1);
 console.log('Verified upright detector and same-source attenuation clearance in',tests.length,'lateral cervical poses');
}finally{globalThis.fetch=fetch0;}
