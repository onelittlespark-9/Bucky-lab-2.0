import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {abdomenRayPose,densityMesh,projectAbdomenDensity,sampleRegisteredHU,type AbdomenDensity} from '../src/core/abdomen-density';
import {parseAbdomenLandmarks,projectAbdomenLandmarks} from '../src/core/abdomen-field-guide';
import {poseRegionalMesh} from '../src/core/regional-mesh';
import type {ElbowSettings} from '../src/core/mesh-elbow';

const root='public/anatomy/registered-abdomen/';
const meta=JSON.parse(readFileSync(root+'source.json','utf8'));
const bytes=readFileSync(root+'density.bin');
const sha=(b:Buffer)=>createHash('sha256').update(b).digest('hex');
assert.equal(sha(bytes),'c6fb2ad4ab1d8bc45222bfa8f10013be60b9616391059c20e95b0480c17aaeeb');
assert.equal(meta.sha256,sha(bytes));
assert.equal(meta.sourceBounds.z0,0,'The pack starts at the first archive slice, not at an interior crop');
const archive=gunzipSync(readFileSync('public/cases/totalseg-s1397/volume.i16.gz'));
const [nx,ny,nz]=meta.dimensions;
assert.equal(archive.length,nx*ny*273*2);
let removed=0,changedRetained=0;
for(let i=0;i<bytes.length;i+=2){
 const a=archive.readInt16LE(i),b=bytes.readInt16LE(i);
 if(a!==b){removed++;if(b!==-1000)changedRetained++;}
}
assert.equal(changedRetained,0,'All modified source samples must be the existing exterior suppression');
const sourceFaceDense=Array.from({length:nx*ny},(_,i)=>bytes.readInt16LE(i*2)).filter(hu=>hu>250).length;
assert.ok(sourceFaceDense>150,'The acquired boundary cuts through high-density source samples');
const hu=new Int16Array(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
const d:AbdomenDensity={region:'Abdomen',hu,dimensions:meta.dimensions,spacingMm:meta.spacingMm,centre:meta.centre,abdomenLandmarks:parseAbdomenLandmarks(meta.landmarks,meta.dimensions,0)};
const mesh=densityMesh(d),w=350,h=430,sid=1100;
const full={x:0,y:0,width:w,height:h};
const settings:ElbowSettings={view:'AP',rotation:0,flexion:0,patientX:0,patientY:0,kVp:73,mAs:25,sidCm:110,field:full,detector:{grid:true,seed:17,quantumNoise:false,scatterModel:'transmitted-single-scatter'}};
function report(patientY:number){
 const p=poseRegionalMesh(mesh,'Abdomen','AP supine',0,0,patientY).abdomenPose!;
 const landmarks=projectAbdomenLandmarks(p,w,h,sid,0)!;
 const a=projectAbdomenDensity(p,{...settings,patientY},w,h);
 const b=projectAbdomenDensity(p,{...settings,patientY,field:{...full,height:380}},w,h);
 const projectedRows:number[]=[];
 let extraAttenuating=0,sourceFaceTissue=0,strongSourceFace=0,shared=0;
 // Pixel-centre intersects the first slice's lower face from the actual focal spot.
 // This tags acquired rays hitting material on that plane, not all artifact pixels.
 for(let i=0;i<a.fieldMask.length;i++){
  if(b.fieldMask[i]){assert.equal(a.lineIntegral[i],b.lineIntegral[i]);shared++;}
  else if(a.lineIntegral[i]>.1)extraAttenuating++;
  const col=i%w,row=Math.floor(i/w),r=abdomenRayPose(p,col+.5-w/2,h/2-row-.5,sid,0);
  const t=(-.5-r.a[2])/(r.b[2]-r.a[2]);
  if(!(t>0&&t<1))continue;
  const x=r.a[0]+t*(r.b[0]-r.a[0]),y=r.a[1]+t*(r.b[1]-r.a[1]);
  if(x<-.5||x>nx-.5||y<-.5||y>ny-.5)continue;
  const v=sampleRegisteredHU(hu,nx,ny,nz,x,y,0);
  if(v<=-350)continue;
  projectedRows.push(row);sourceFaceTissue++;
  if(v>250)strongSourceFace++;
 }
 let lastOccupied=-1;
 for(let i=a.lineIntegral.length-1;i>=0;i--)if(a.lineIntegral[i]>.1){lastOccupied=Math.floor(i/w);break;}
 return {patientY,bladderLastMm:landmarks[2].field.y+landmarks[2].field.height,sourceFaceTissue,strongSourceFace,sourceFaceRows:[Math.min(...projectedRows),Math.max(...projectedRows)],lastOccupied,extraAttenuating,shared};
}
const nominal=report(0),lifted=report(75);
console.log(JSON.stringify({sourceFaceDense,removed,rawSha256:sha(archive),nominal,lifted},null,2));
assert.equal(sha(archive),'4f463f786179e31febf0f051305567774265bcd0f997a8e759d0f10067498dc2');
assert.equal(removed,2325899);
assert.equal(sourceFaceDense,349);
assert.ok(nominal.bladderLastMm>424&&nominal.bladderLastMm<425);
assert.ok(nominal.lastOccupied===429&&nominal.extraAttenuating===17500);
assert.ok(lifted.bladderLastMm>330&&lifted.bladderLastMm<332);
assert.ok(lifted.sourceFaceRows[1]<400&&lifted.lastOccupied<400);
assert.ok(lifted.strongSourceFace>500&&lifted.extraAttenuating>3000);
assert.equal(nominal.shared,133000);
assert.equal(lifted.shared,133000);
