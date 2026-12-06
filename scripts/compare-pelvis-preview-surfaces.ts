// Compare the actual depth and light from matched tube-eye positions. Neither
// the room shader nor the exposure model changes between candidates.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {decodeRegionalMesh,poseRegionalMesh,type RegionalRegistration} from '../src/core/regional-mesh';
import {renderRoomSurface} from '../src/core/room-surface-projection';
import type {PosedElbow} from '../src/core/mesh-elbow';
import {selectOpenPelvis} from './pelvis-source-selection';
import {supportSharedPelvis} from './pelvis-review/support';

const [older,newer]=process.argv.slice(2);
assert.ok(older&&newer,'Pass both candidate data directories');
const read=async(file:string,registration:RegionalRegistration)=>{
 const bytes=await readFile(file);
 return {...decodeRegionalMesh(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength) as ArrayBuffer),registration};
};
const geometry={sidMm:1100,sourceDistanceMm:1100,beam:'vertical' as const,detectorWidthMm:430,detectorHeightMm:350,tubeAngleDeg:0,field:{x:0,y:0,width:100,height:100}};
function optical(pose:PosedElbow){
 const skin=pose.regionalEnvelopeLayer!;
 const pos=new Float32Array(pose.layers.filter(l=>l===skin).length*9),colours=pos.slice();
 for(let i=0,j=0;i<pose.layers.length;i++)if(pose.layers[i]===skin){
  pos.set(pose.positions.subarray(i*9,i*9+9),j);
  colours.set(pose.colours.subarray(i*9,i*9+9),j);j+=9;
 }
 return renderRoomSurface({positions:pos,colours,kind:'triangles'},geometry,1,0,true);
}
const parent='public/anatomy/regional/abdomen',original=selectOpenPelvis(await read(parent+'.bin',JSON.parse(await readFile(parent+'.json','utf8'))));
const out=[];
for(const dir of [older,newer]){
 const m=JSON.parse(await readFile(dir+'/candidate.json','utf8'));
 const mesh=await read(dir+'/candidate.bin',m.registration);
 const {pose:tested}=supportSharedPelvis(poseRegionalMesh(mesh,'Pelvis','AP',0,0,0));
 const reference=poseRegionalMesh(original,'Pelvis','AP',0,0,0);
 const dz=tested.positions[2]-reference.positions[2];
 for(let i=2;i<reference.positions.length;i+=3)reference.positions[i]+=dz;
 const a=optical(tested),ref=optical(reference),w=a.width,h=a.height;
 // Use only the central trunk region common to both images, avoiding strong
 // normal changes at the edge and the external limb contours.
 const depth:number[]=[],stripe:number[]=[];
 for(let y=10;y<105;y++)for(let x=Math.floor(w*.25);x<Math.floor(w*.75);x++){
  const i=y*w+x;
  if(![i-w,i,i+w].every(j=>Number.isFinite(a.depth[j])&&Number.isFinite(ref.depth[j])))continue;
  depth.push(Math.abs(a.depth[i]-ref.depth[i]));
  stripe.push(Math.abs((a.depth[i-w]-2*a.depth[i]+a.depth[i+w])-(ref.depth[i-w]-2*ref.depth[i]+ref.depth[i+w])));
 }
 const quant=(d:number[],p:number)=>d.sort((a,b)=>a-b)[Math.floor(d.length*p)];
 await writeFile(dir+'/eye.ppm',Buffer.concat([Buffer.from('P6\n'+w+' '+h+'\n255\n'),Buffer.from(a.data.filter((_,i)=>i%4!==3))]));
 out.push({dir,hash:m.sha256,matchedPixels:depth.length,depthErrorP95Mm:quant(depth,.95),rowRippleErrorP95Mm:quant(stripe,.95)});
}
console.log(JSON.stringify(out,null,2));
const [before,after]=out;
assert.equal(before.matchedPixels,after.matchedPixels,'Compare identically valid central optical pixels');
assert.ok(after.matchedPixels>=10000,'Image does not provide enough comparable central skin pixels');
assert.ok(after.rowRippleErrorP95Mm<before.rowRippleErrorP95Mm*.35,'Source contour must meaningfully reduce the stepped longitudinal depth pattern');
assert.ok(after.depthErrorP95Mm<before.depthErrorP95Mm*.9,'Smoother output must also better follow the native surface, not just blur it');
