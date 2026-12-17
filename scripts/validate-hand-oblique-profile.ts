import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decodeRegionalMesh,poseRegionalMesh,withRegionalEnvelope,type RegionalRegistration} from '../src/core/regional-mesh';
import {supportMeshOnTable} from '../src/core/mesh-table-support';
import {renderRoomSurface} from '../src/core/room-surface-projection';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';
import {regionalDetectorCm} from '../src/core/detector-workspace';

const path='public/anatomy/regional/hand';
const registration=JSON.parse(readFileSync(path+'.json','utf8')) as RegionalRegistration;
const raw=decodeRegionalMesh(Uint8Array.from(readFileSync(path+'.bin')).buffer);
const mesh=withRegionalEnvelope({...raw,registration});
const labels=['ta2-x-first-metacarpal-bone.l','ta2-x-second-metacarpal-bone.l','ta2-1269.l','ta2-x-fourth-metacarpal-bone.l','ta2-x-fifth-metacarpal-bone.l'];
const groups=labels.map(label=>{
 const layer=registration.bones.indexOf(label);
 assert.ok(layer>=0,label);
 const triangles=Array.from(raw.layers.keys()).filter(i=>raw.layers[i]===layer).map(i=>i*9);
 const ys=triangles.flatMap(i=>[raw.positions[i+1],raw.positions[i+4],raw.positions[i+7]]);
 const lo=Math.min(...ys),hi=Math.max(...ys);
 assert.ok(hi-lo>15,label);
 return {triangles,lo,hi};
});
// Clip native triangles to a fractional bone-length band before projection.
// This is a reproducible silhouette proxy, not a segmented articular surface.
function profile(p:Float32Array,group:typeof groups[number],from:number,to:number,g:Parameters<typeof renderRoomSurface>[1],samples:1|2){
 const {lo,hi,triangles}=group;
 type V=[number,number,number,number];
 const clip=(polygon:V[],limit:number,direction:number):V[]=>polygon.flatMap((a,i)=>{
  const b=polygon[(i+1)%polygon.length],aIn=(a[3]-limit)*direction>=0,bIn=(b[3]-limit)*direction>=0;
  if(aIn===bIn)return aIn?[a]:[];
  const t=(limit-a[3])/(b[3]-a[3]);
  const point:V=[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),a[2]+t*(b[2]-a[2]),limit];
  return aIn?[a,point]:[point];
 });
 const positions=Float32Array.from(triangles.flatMap(i=>{
  const poly=clip(clip([i,i+3,i+6].map(j=>[p[j],p[j+1],p[j+2],raw.positions[j+1]]),lo+from*(hi-lo),1),lo+to*(hi-lo),-1);
  return poly.slice(2).flatMap((v,i)=>[...poly[0].slice(0,3),...poly[i+1].slice(0,3),...v.slice(0,3)]);
 }));
 const {depth,width,height,visible}=renderRoomSurface({positions,colours:new Float32Array(positions.length),kind:'triangles'},g,1,0,true,undefined,undefined,samples);
 assert.ok(visible>0);
 return {depth,visible,cellArea:g.detectorWidthMm*g.detectorHeightMm/(width*height)};
}
function overlap(a:ReturnType<typeof profile>,b:ReturnType<typeof profile>){
 assert.equal(a.depth.length,b.depth.length);
 return a.depth.reduce((count,z,i)=>count+Number(Number.isFinite(z)&&Number.isFinite(b.depth[i])),0)*a.cellArea;
}
function probe(id:string,rotation:number,samples:1|2){
 const exam=RADIOGRAPHIC_POSITIONS.find(e=>e.id===id)!;
 const [detectorWidthMm,detectorHeightMm]=regionalDetectorCm(exam).map(v=>v*10);
 const sidMm=exam.exposure.sidCm*10;
 const g={detectorWidthMm,detectorHeightMm,beam:exam.beam,sidMm,sourceDistanceMm:sidMm,tubeAngleDeg:exam.tubeAngleDeg,field:{x:0,y:0,width:detectorWidthMm,height:detectorHeightMm}};
 const {pose}=supportMeshOnTable(poseRegionalMesh(mesh,'Hand',exam.projection,rotation,0,0),g);
 const heads=groups.map(j=>profile(pose.positions,j,.8,1,g,samples));
 const shafts=groups.map(j=>profile(pose.positions,j,.35,.65,g,samples));
 return {
  firstSecond:overlap(heads[0],heads[1]),secondThird:overlap(heads[1],heads[2]),
  thirdFourth:overlap(heads[2],heads[3]),fourthFifth:overlap(heads[3],heads[4]),
  shaftThirdFourth:overlap(shafts[2],shafts[3]),shaftFourthFifth:overlap(shafts[3],shafts[4]),
 };
}
for(const samples of [1,2] as const){
 const pa=probe('hand-pa',0,samples),standard=probe('hand-oblique',0,samples);
 const under=probe('hand-oblique',-15,samples),over=probe('hand-oblique',15,samples);
 assert.ok(Object.values(pa).every(v=>v===0));
 assert.equal(standard.firstSecond,0);
 assert.ok(standard.fourthFifth>8&&standard.fourthFifth<16);
 assert.equal(standard.shaftThirdFourth+standard.shaftFourthFifth,0);
 assert.equal(under.fourthFifth,0);
 assert.ok(over.thirdFourth>20&&over.fourthFifth>30);
 assert.ok(over.shaftFourthFifth>35);
 console.log({samples,pa,standard,under,over});
}
