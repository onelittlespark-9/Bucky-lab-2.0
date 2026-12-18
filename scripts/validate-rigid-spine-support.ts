import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {abdomenRayPose,loadAbdomenDensity,projectAbdomenDensity,type AbdomenPose} from '../src/core/abdomen-density';
import {nearestSkinInFootprint} from '../src/core/lateral-detector-contact';
import type {ElbowSettings} from '../src/core/mesh-elbow';
import {poseRegionalMesh} from '../src/core/regional-mesh';
import {isRigidLateralSpine,nearestDensityDepth,supportRigidLateralSpine} from '../src/core/rigid-spine-support';
import {detectorHousing,roomTabletop} from '../src/core/room-geometry';

const g={detectorWidthMm:350,detectorHeightMm:430,beam:'vertical' as const};
const blocks=[detectorHousing(g),roomTabletop(g,true)];
const tiny={centre:[0,0,0] as [number,number,number],size:[2,2,2] as [number,number,number]};
const corner=nearestSkinInFootprint(Float32Array.of(-4,-4,-8,4,-4,0,0,4,4),tiny);
assert.ok(corner&&Math.abs(corner[2]+2)<1e-6,'A triangle with no vertex inside the footprint must still contribute');
assert.equal(nearestSkinInFootprint(Float32Array.of(2,2,-10,4,2,-10,2,4,-10),tiny),null);
assert.equal(isRigidLateralSpine('Cervical spine','Lateral erect'),false);
assert.equal(isRigidLateralSpine('Lumbar spine','AP'),false);

function bruteDensityDepth(p:AbdomenPose){
 const {dimensions:[nx,ny,nz],spacingMm:[sx,sy],centre:[cx,cy],hu}=p.density;
 const xTerm=-sx*p.sin,yTerm=sy*p.cos;
 let near=Infinity;
 for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
  if(hu[(z*ny+y)*nx+x]!<=-950)continue;
  const a=xTerm>0?Math.max(-.5,x-1):Math.min(nx-.5,x+1);
  const b=yTerm>0?Math.max(-.5,y-1):Math.min(ny-.5,y+1);
  near=Math.min(near,p.z+xTerm*(a-cx)+yTerm*(b-cy));
 }
 return near;
}

const externalFetch=globalThis.fetch;
globalThis.fetch=async url=>new Response(new Uint8Array(readFileSync('public'+String(url))));
try{
 for(const region of ['Lumbar spine','Thoracic spine'] as const){
  const mesh=await loadAbdomenDensity(region);
  assert.ok(mesh.densityRoomContext&&mesh.densityRoomSkin);
  const margins:number[]=[];
  for(const [rot,x,y] of [[0,0,0],[-45,-100,100],[-25,100,-100],[18,42,64],[45,100,-100]] as const){
   const raw=poseRegionalMesh(mesh,region,'Lateral',rot,x,y),a=raw.abdomenPose!;
   const {pose,correctionMm}=supportRigidLateralSpine(raw,g),b=pose.abdomenPose!;
   assert.equal(a.density,b.density);
   assert.deepEqual([a.cos,a.sin,a.x,a.y],[b.cos,b.sin,b.x,b.y]);
   assert.ok(Math.abs(nearestDensityDepth(a)-bruteDensityDepth(a))<1e-7);
   assert.ok(nearestDensityDepth(b)>=.99999);
   assert.ok(correctionMm>0);
   assert.equal(supportRigidLateralSpine(pose,g).correctionMm<.00003,true);
   for(const [old,moved] of [[raw.positions,pose.positions],[raw.densityRoomSkin!,pose.densityRoomSkin!],[raw.densityRoomContext!,pose.densityRoomContext!]]){
    assert.equal(old.length,moved.length);
    for(let i=0;i<old.length;i+=3){
     assert.equal(old[i],moved[i]);assert.equal(old[i+1],moved[i+1]);
     assert.ok(Math.abs(moved[i+2]!-old[i+2]!-correctionMm)<.00005);
    }
   }
   for(const points of [pose.densityRoomSkin!,pose.densityRoomContext!])for(const block of blocks){
    const q=nearestSkinInFootprint(points,block);
    if(q){
     const clearance=q[2]-(block.centre[2]+block.size[2]/2);
     assert.ok(clearance>=.9999);
     margins.push(clearance);
    }
   }
   if(region==='Lumbar spine'){
    const optical=pose.densityPositioningSkin!,unsmoothedContact={...raw,densityPositioningSkin:undefined};
    assert.ok(optical.length>raw.densityRoomSkin!.length);
    assert.equal(supportRigidLateralSpine(unsmoothedContact,g).correctionMm,correctionMm);
    for(let i=2;i<optical.length;i+=3)assert.ok(Math.abs(optical[i]-raw.densityPositioningSkin![i]-correctionMm)<.00005);
    for(const block of blocks){
     const near=nearestSkinInFootprint(optical,block);
     if(near)assert.ok(near[2]>=block.centre[2]+block.size[2]/2,'Smoother tube-eye skin must not intersect support');
    }
   }
   if(rot===0){
    const contact=nearestSkinInFootprint(raw.densityRoomContext!,blocks[1])!;
    assert.ok(contact[2]<-90,'Reproduce penetration on the original matched pose');
    const ran=abdomenRayPose(b,0,0,region==='Lumbar spine'?1500:1100,0);
    // At 90 degrees ray depth maps exactly along source X, without
    // shifting the superior reference coordinate or changing source values.
    assert.ok(Math.abs(ran.a[0]-(a.density.centre[0]+b.z/a.density.spacingMm[0]))<1e-7);
    assert.equal(ran.a[2],a.density.centre[2]);
    const w=350,h=430,field={x:55,y:35,width:240,height:360};
    const cfg:ElbowSettings={view:'AP',rotation:0,flexion:0,patientX:0,patientY:0,kVp:region==='Lumbar spine'?90:81,mAs:40,sidCm:region==='Lumbar spine'?150:110,field};
    const legacy=projectAbdomenDensity(a,cfg,w,h),fixed=projectAbdomenDensity(b,cfg,w,h);
    assert.deepEqual(legacy.fieldMask,fixed.fieldMask);
    let changed=0,added=0,priorCentre=0,fixedCentre=0;
    for(let i=0;i<legacy.lineIntegral.length;i++){
     if(Math.abs(fixed.lineIntegral[i]!-legacy.lineIntegral[i]!)>.25)changed++;
     if(legacy.lineIntegral[i]!<=.05&&fixed.lineIntegral[i]!>.05)added++;
     if(i%w>=145&&i%w<205&&Math.floor(i/w)>=185&&Math.floor(i/w)<245){
      priorCentre+=legacy.lineIntegral[i]!/3600;fixedCentre+=fixed.lineIntegral[i]!/3600;
     }
    }
    assert.ok(changed>10000);
    assert.ok(fixedCentre>priorCentre,'Recovered attenuation on centre rays should not be cut off at the detector');
    console.log(region,{priorTableDepth:contact[2],correctionMm,changed,added,priorCentre,fixedCentre});
   }
  }
  console.log(region,'minimum tested optical support gap',Math.min(...margins));
 }
}finally{globalThis.fetch=externalFetch;}
