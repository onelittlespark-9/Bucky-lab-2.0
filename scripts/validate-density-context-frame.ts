import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {loadAbdomenDensity} from '../src/core/abdomen-density';
import {DENSITY_ROOM_CONTEXT_DIR,DENSITY_ROOM_CONTEXT_FRAME} from '../src/core/density-source-frame';
import {REGISTERED_DENSITY_REGIONS} from '../src/core/registered-density-regions';
import {poseRegionalMesh} from '../src/core/regional-mesh';
import {renderRoomSurface} from '../src/core/room-surface-projection';

const dir='public/anatomy/'+DENSITY_ROOM_CONTEXT_DIR;
const context=JSON.parse(readFileSync(dir+'/source.json','utf8'));
const exterior=readFileSync(dir+'/exterior.i16');
assert.equal(context.version,2);
assert.equal(context.frame,DENSITY_ROOM_CONTEXT_FRAME);
assert.equal(createHash('sha256').update(exterior).digest('hex'),context.meshSha256);
const originalFetch=globalThis.fetch;
globalThis.fetch=async input=>{
 const p=String(input);
 assert.match(p,/^\/anatomy\/registered-/);
 return new Response(new Uint8Array(readFileSync('public'+p)));
};

try{
 for(const region of REGISTERED_DENSITY_REGIONS){
  const mesh=await loadAbdomenDensity(region);
  assert.ok(mesh.densityRoomContext,'Expected real authenticated contextual exterior');
  assert.ok(mesh.abdomenDensity&&mesh.densityRoomSkin);
  const centre=context.regions[region.toLowerCase().replaceAll(' ','-')].centre as [number,number,number];
  const spacing=mesh.abdomenDensity.spacingMm;
  const legacy=mesh.densityRoomContext.slice();
  // Reconstruct the old signed-depth error from exactly the same source
  // contours in order to compare geometry without any shading or source change.
  for(let k=2;k<legacy.length;k+=3)legacy[k]=-legacy[k];
  const g={sidMm:1100,sourceDistanceMm:1100,tubeAngleDeg:0,detectorWidthMm:250,detectorHeightMm:260,beam:'vertical' as const,field:{x:0,y:0,width:100,height:100}};
  const depth=(p:Float32Array)=>renderRoomSurface({positions:p,colours:new Float32Array(p.length),kind:'triangles'},g,1,0,false,([x,y])=>[x,y]).depth;
  // At zero yaw local X and superior height are untouched by the sign
  // mistake. Compare depth surfaces against the separately derived local
  // exterior from actual regional voxels, across a common central field.
  const [reference,prior,fixed]=[mesh.densityRoomSkin,legacy,mesh.densityRoomContext].map(depth);
  function stats(b:Float32Array){
   const samples=[];
   for(let r=48;r<212;r++)for(let c=32;c<218;c++){
    const i=r*250+c,delta=Math.abs(reference[i]!-b[i]!);
    if(Number.isFinite(delta))samples.push(delta);
   }
   samples.sort((a,b)=>a-b);
   return {pixels:samples.length,median:samples[Math.floor(samples.length*.5)]!,p95:samples[Math.floor(samples.length*.95)]!};
  }
  const bad=stats(prior),good=stats(fixed);
  assert.ok(good.pixels>2500);
  assert.ok(good.median<10&&good.median<bad.median*.3,'Signed depth must align with local anatomy');
  // Centre offsets rebase coordinates only. Translations, yaw and old
  // acquisition contact remain one shared transform.
  const a=poseRegionalMesh({...mesh,densityRoomContext:undefined},region,'AP',17,23,-32);
  const b=poseRegionalMesh(mesh,region,'AP',17,23,-32);
  assert.deepEqual(a.abdomenPose,b.abdomenPose);
  assert.deepEqual(a.positions,b.positions);
  assert.deepEqual(a.densityRoomSkin,b.densityRoomSkin);
  assert.equal(mesh.densityRoomContext[2],Math.fround(Math.fround(exterior.readInt16LE(4)*context.scaleMm)-centre[1]*spacing[1]),
    'Exterior depth must rebase by subtracting the millimetre source centre');
  console.log(region,{prior:bad,fixed:good});
 }
}finally{globalThis.fetch=originalFetch;}
