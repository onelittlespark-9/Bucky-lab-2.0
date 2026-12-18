import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {renderRoomSurface} from '../src/core/room-surface-projection';
import {readFile} from 'node:fs/promises';
import {densityMesh,projectAbdomenDensity,sampleRegisteredHU,abdomenRayPose,type AbdomenPose,type AbdomenDensity} from '../src/core/abdomen-density';
import {chestSpectrum} from '../src/core/chest-physics';
import {externalSkinMask} from '../src/core/density-room-surface';
import {atlasTorsoDisplay,poseRegionalMesh} from '../src/core/regional-mesh';
import type {ElbowSettings} from '../src/core/mesh-elbow';
import {REGISTERED_DENSITY_REGIONS,registeredDensityRegion,densityRegionSlug} from '../src/core/registered-density-regions';
const oneCell=Int16Array.from([0,40,80,120,160,200,240,280]);
assert.equal(sampleRegisteredHU(oneCell,2,2,2,.5,.5,.5),140,'partial-volume midpoint must interpolate all eight neighbours');
assert.equal(sampleRegisteredHU(oneCell,2,2,2,1.4,-.4,.5),120,'source-edge interpolation must clamp to the acquired grid');
const contour=Uint8Array.from([
 0,0,0,0,0,0,0,
 0,1,1,1,1,1,0,
 0,1,0,1,0,0,0,
 0,1,1,1,1,1,0,
 0,0,0,0,0,0,0,
]);
const exterior=externalSkinMask(contour,[7,5,1]);
assert.equal(exterior[16],1,'Enclosed air does not create a hole in the visible skin');
assert.equal(exterior[18],0,'An exterior-connected gap must not be filled');
assert.equal(contour[16],0,'Visible contour must not modify input geometry or density');
const hu=new Int16Array(20*20*20).fill(30);
for(let z=0;z<20;z++)for(let y=0;y<20;y++)for(let x=0;x<20;x++){const i=(z*20+y)*20+x;if(x<3)hu[i]=-900;else if(x>15)hu[i]=650;}
const density:AbdomenDensity={hu,dimensions:[20,20,20],spacingMm:[3,3,3],centre:[9.5,9.5,9.5]};
const p:AbdomenPose={density,cos:1,sin:0,x:0,y:0,z:40},cfg:ElbowSettings={view:'AP',rotation:0,flexion:0,patientX:0,patientY:0,kVp:75,mAs:25,sidCm:110,field:{x:0,y:0,width:80,height:80}};
// A uniform source has a known physical thickness; the ray step length
// must not be omitted or counted twice during interpolation.
const uniform=projectAbdomenDensity({...p,density:{...density,hu:new Int16Array(20**3)}},{...cfg,field:{x:0,y:0,width:1,height:1}},1,1);
const truth=-Math.log(chestSpectrum(cfg.kVp).reduce((a,s)=>a+s.weight*Math.exp(-60*s.soft),0));
assert.ok(Math.abs(uniform.lineIntegral[0]-truth)<.0001,'uniform 60 mm water attenuation');
const base=projectAbdomenDensity(p,cfg,80,80);
assert.ok(base.lineIntegral[40*80+20]>base.lineIntegral[40*80+60],'bone vs gas attenuation');
const moved=projectAbdomenDensity({...p,x:10},cfg,80,80);
assert.ok(moved.lineIntegral.some((v,i)=>Math.abs(v-base.lineIntegral[i])>.1));
const narrow=projectAbdomenDensity(p,{...cfg,field:{x:0,y:0,width:40,height:80}},80,80);
assert.ok(narrow.lineIntegral.every((v,i)=>i%80<40||v===0));
const r=abdomenRayPose(p,0,0,1100,0);assert.equal(r.a[0],9.5);assert.equal(r.a[2],9.5);
for(const region of REGISTERED_DENSITY_REGIONS){
const root='public/anatomy/registered-'+densityRegionSlug(region),meta=JSON.parse(await readFile(root+'/source.json','utf8')),bytes=await readFile(root+'/density.bin');
const data=new Int16Array(bytes.length/2);for(let i=0;i<data.length;i++)data[i]=bytes.readInt16LE(i*2);
const mesh=densityMesh({region,hu:data,dimensions:meta.dimensions,spacingMm:meta.spacingMm,centre:meta.centre});
if(region==='Abdomen'){
 const positions=mesh.densityRoomSkin!;
 const g={sidMm:1100,tubeAngleDeg:0,sourceDistanceMm:1100,detectorWidthMm:500,detectorHeightMm:470,field:{x:0,y:0,width:100,height:100},beam:'vertical' as const};
 const {depth,width,height,visible}=renderRoomSurface({positions,colours:new Float32Array(positions.length),kind:'triangles'},g,1,0,true,([x,y])=>[x,y]);
 const jumps:number[]=[];
 // Frontal optical samples at 1 mm, excluding the cropped ends and the
 // lateral margins. Compare second differences of depth, not pixel lighting.
 for(let y=16;y<height-16;y++)for(let x=60;x<width-60;x++){
  const i=y*width+x;
  const k=Math.max(Math.abs(depth[i-1]-2*depth[i]+depth[i+1]),Math.abs(depth[i-width]-2*depth[i]+depth[i+width]));
  if(Number.isFinite(k))jumps.push(k);
 }
 jumps.sort((a,b)=>a-b);
 assert.ok(jumps.length>120000&&visible>177000&&visible<183000,'Keep the registered abdominal silhouette and depth coverage');
 const p95=jumps[Math.floor(jumps.length*.95)];
 assert.ok(p95<.55,`Reduce voxel stair-stepping; prior pinned source P95 was 0.692 mm, got ${p95}`);
 assert.ok(positions.length/9<180000,'Bound mobile optical triangle count');
 assert.equal(createHash('sha256').update(new Uint8Array(mesh.positions.buffer)).digest('hex'),
  'f146d323d5810bf325078947528e55de277297f0bc6cd3148f340d45bafd7b5f','Keep the exact existing contact-proxy vertices');
 console.log('Abdomen partial-volume optical surface',{visible,p95,triangles:positions.length/9});
}
if(region==='Lumbar spine'){
 const previous=mesh.densityRoomSkin!,continuous=mesh.densityPositioningSkin!;
 assert.ok(continuous.length/9<180000,'Bound the optical surface size');
 const g={sidMm:1100,tubeAngleDeg:0,sourceDistanceMm:1100,detectorWidthMm:500,detectorHeightMm:470,field:{x:0,y:0,width:100,height:100},beam:'vertical' as const};
 for(const side of [false,true]){
  const profiles=[previous,continuous].map(source=>{
   const positions=source.slice();
   if(side)for(let i=0;i<positions.length;i+=3){const x=positions[i];positions[i]=-positions[i+2];positions[i+2]=x;}
   const {depth,width,height,visible}=renderRoomSurface({positions,colours:new Float32Array(positions.length),kind:'triangles'},g,1,0,true,([x,y])=>[x,y]);
   const steps:number[]=[];
   for(let y=16;y<height-16;y++)for(let x=60;x<width-60;x++){
    const i=y*width+x,k=Math.max(Math.abs(depth[i-1]-2*depth[i]+depth[i+1]),Math.abs(depth[i-width]-2*depth[i]+depth[i+width]));
    if(Number.isFinite(k))steps.push(k);
   }
   steps.sort((a,b)=>a-b);
   return {visible,p95:steps[Math.floor(steps.length*.95)]};
  });
  assert.ok(profiles[1].visible/profiles[0].visible>.97,'Keep the optical anatomy coverage');
  assert.ok(profiles[1].p95<profiles[0].p95*.8,'Reduce large depth steps in frontal and side profiles');
  console.log('Lumbar optical profile',side?'side':'front',profiles);
 }
}else assert.equal(mesh.densityPositioningSkin,undefined,'Do not change other regions');
const pose=poseRegionalMesh(mesh,region,'AP',0,0,0);
assert.ok(pose.abdomenPose?.density===mesh.abdomenDensity);
const registration=mesh.registration!;
const skin=atlasTorsoDisplay(pose,registration,false,1).skin;
if(region==='Lumbar spine'){
 assert.equal(skin.positions,pose.densityRoomSkin);
 assert.equal(atlasTorsoDisplay(pose,registration,false,1,false,true).skin.positions,pose.densityPositioningSkin);
}
const legacy={...mesh,densityRoomSkin:undefined};
const referencePose=poseRegionalMesh(legacy,region,'AP',0,0,0);
assert.ok(skin.positions.length>0&&skin.positions.every(Number.isFinite),'Smooth patient exterior exists');
assert.ok(skin.positions.some(v=>Math.abs(v/3-Math.round(v/3))>.02),'Preview contains sub-voxel corners');
assert.deepEqual(pose.abdomenPose,referencePose.abdomenPose,'Visual skin must not move the acquisition pose');
assert.deepEqual(pose.positions,referencePose.positions,'Visible smoothing must not change the existing geometry used for contact');
const optical=new Float32Array([10,20,30,40,50,60,70,80,90]);
const framed=poseRegionalMesh({...mesh,densityRoomContext:optical},region,'Lateral',0,13,21);
const regionalOnly=poseRegionalMesh(mesh,region,'Lateral',0,13,21);
assert.deepEqual(framed.abdomenPose,regionalOnly.abdomenPose,'Room context must not move exposure geometry in a translated lateral pose');
assert.deepEqual(framed.positions,regionalOnly.positions);
const c=framed.abdomenPose!;
for(let i=0;i<optical.length;i+=3){
 assert.ok(Math.abs(framed.densityRoomContext![i]-(-optical[i+2]+13))<1e-5);
 assert.equal(framed.densityRoomContext![i+1],optical[i+1]+21);
 assert.ok(Math.abs(framed.densityRoomContext![i+2]-(optical[i]+c.z))<1e-4);
}
assert.equal(atlasTorsoDisplay(framed,registration,false,1,true).skin.positions,framed.densityRoomContext);
assert.equal(atlasTorsoDisplay(framed,registration,false,1).skin.positions,framed.densityRoomSkin);
const moved=poseRegionalMesh(mesh,region,'AP',0,0,82);
const movedSkin=atlasTorsoDisplay(moved,registration,false,1).skin.positions;
assert.equal(movedSkin.length,skin.positions.length,'Translating the model must not recrop the source exterior');
for(let j=1;j<movedSkin.length;j+=3)assert.ok(Math.abs(movedSkin[j]-skin.positions[j]-82)<.0001);
const actual=projectAbdomenDensity(pose.abdomenPose!,{...cfg,field:{x:0,y:0,width:175,height:215}},175,215);
assert.ok(actual.lineIntegral.filter(v=>v>1).length>1000,'actual source projection must contain tissue');
const lateral=poseRegionalMesh(mesh,region,'Lateral',0,0,0);assert.ok(lateral.abdomenPose);assert.ok(Math.abs(lateral.abdomenPose!.cos)<1e-6);
const rotated=projectAbdomenDensity(lateral.abdomenPose!,{...cfg,field:{x:0,y:0,width:175,height:215}},175,215);assert.ok(rotated.lineIntegral.some((v,i)=>Math.abs(v-actual.lineIntegral[i])>.1),region+' lateral must change projection');
console.log(region,'source density, common pose, lateral projection passed');
}
for(const region of ['Elbow','Knee','Forearm','Wrist','Hand','Hip','Femur','Shoulder','Humerus','Ankle','Foot','Tibia/fibula','Facial bones','Chest'])assert.equal(registeredDensityRegion(region),false,region+' must retain the existing projection/hinge path');
assert.equal(registeredDensityRegion('Cervical spine','Odontoid open mouth'),false);
