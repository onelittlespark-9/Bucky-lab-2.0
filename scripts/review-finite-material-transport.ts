// Offline transport fixture; no patient meshes, dose inference, or acquisition switch.
import assert from 'node:assert/strict';
import {BoxGeometry} from 'three';
import {chestSpectrum, regionalRay} from '../src/core/chest-physics';
import {pairedMaterialPath} from '../src/core/projection-material-path';
import type {MaterialLengths} from '../src/core/regional-materials';

type V = readonly [number, number, number];
type Box = readonly [V, V];
type Material = 'bone' | 'organ' | 'muscle' | 'gas';
const envelope: Box = [[-69, -54, 91], [68, 53, 302]];
const compartments: Record<Material, readonly Box[]> = {
 bone: [[[-24, -24, 207], [26, 25, 260]]],
 organ: [[[-61, -36, 109], [11, 34, 138]], [[-57, -39, 155], [18, 38, 177]]],
 muscle: [[[-56, -38, 271], [58, 37, 290]]],
 gas: [[[5, -28, 184], [55, 27, 202]]],
};
const keys = Object.keys(compartments) as Material[];
const sd = 1096.21, cortexMm = 3;
// The explicit shell cap is in physical mm in this fixture. This does not
// select or calibrate a shell model for the current patient renderer.
function project(p: V, sx: number, sy: number): V {
 assert.ok(p[2] > 0 && p[2] < sd, 'Fixture requires a mesh contained in the source-detector slab');
 const m = sd / (sd - p[2]);
 return [(p[0] - sx * p[2] / sd) * m, (p[1] - sy * p[2] / sd) * m, p[2]];
}
function triangles(box: Box, sx: number, sy: number): V[][] {
 const [lo, hi] = box;
 const geom = new BoxGeometry(1, 1, 1);
 const p = geom.getAttribute('position'), idx = geom.getIndex()!;
 const vertices = Array.from({length:p.count}, (_, i) => project([
  lo[0] + (p.getX(i) + .5) * (hi[0] - lo[0]),
  lo[1] + (p.getY(i) + .5) * (hi[1] - lo[1]),
  lo[2] + (p.getZ(i) + .5) * (hi[2] - lo[2]),
 ], sx, sy));
 const ts = Array.from({length:idx.count / 3}, (_,i) => verticesForFace(i));
 function verticesForFace(i: number) { return [0,1,2].map(k => vertices[idx.getX(i*3+k)]); }
 geom.dispose();
 return ts;
}
// Perspective-correct depth from projected triangles; unlike the oracle,
// this never intersects a 3D ray with a box.
function hits(ts: V[][], x: number, y: number): number[] {
 const zs: number[] = [];
 for (const [a,b,c] of ts) {
  const det = (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  if (Math.abs(det) < 1e-10) continue;
  const u = ((x-a[0])*(c[1]-a[1])-(y-a[1])*(c[0]-a[0]))/det;
  const v = ((b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0]))/det;
  if (Math.min(u,v,1-u-v) >= -1e-10)
   zs.push(sd - 1/((1-u-v)/(sd-a[2]) + u/(sd-b[2]) + v/(sd-c[2])));
 }
 return zs;
}
// Independent analytic finite-segment slab clipping, in true physical mm.
function chord(box: Box, source: V, pixel: V): number {
 let lo = 0, hi = 1;
 const delta = pixel.map((p,i) => p-source[i]);
 for (let i=0;i<3;i++) {
  if (delta[i] === 0) {
   if (source[i]<box[0][i] || source[i]>box[1][i]) return 0;
   continue;
  }
  const a=(box[0][i]-source[i])/delta[i], b=(box[1][i]-source[i])/delta[i];
  lo=Math.max(lo,Math.min(a,b)); hi=Math.min(hi,Math.max(a,b));
 }
 return Math.max(0,hi-lo)*Math.hypot(...delta);
}
assert.equal(chord([[-1,-1,-3],[1,1,-1]],[0,0,sd],[0,0,0]),0,'Behind detector is excluded');
assert.equal(chord([[-1,-1,sd+1],[1,1,sd+3]],[0,0,sd],[0,0,0]),0,'Behind focal spot is excluded');
assert.throws(() => project([0,0,-1],0,0), /contained/);
assert.throws(() => project([0,0,sd],0,0), /contained/);

for (const [sx,sy] of [[0,0],[63.2179,35],[-63.2179,-35],[240,-170]]) {
 const source:V = [sx,sy,sd];
 const prepare = (ox:number,oy:number) => ({
  outer:triangles(envelope,ox,oy),
  layers:Object.fromEntries(keys.map(k=>[k,compartments[k].flatMap(b=>triangles(b,ox,oy))])) as Record<Material,V[][]>,
 });
 const actual = prepare(sx,sy), legacy = prepare(0,0);
 const axial = (p:typeof actual,x:number,y:number) => {
  const hs = hits(p.outer,x,y), lo = Math.min(...hs), hi = Math.max(...hs);
  const depths = Object.fromEntries(keys.map(k=>[k,pairedMaterialPath(hits(p.layers[k],x,y),lo,hi)])) as Record<Material,number>;
  return {outer:Math.max(0,hi-lo),depths};
 };
 const lengths = (d:MaterialLengths,f:number) => Object.fromEntries(keys.map(k=>[k,(d[k]??0)*f])) as Record<Material,number>;
 let useful=0, mixed=0, gap=0, maxMm=0, maxTau=0, legacyMax=0, shearOnlyMax=0, afterMixMax=0;
 for(let y=-105.5;y<106;y+=3) for(let x=-143.5;x<144;x+=3) {
  const pixel:V=[x,y,0], depth=axial(actual,x,y), old=axial(legacy,x,y);
  const outer=chord(envelope,source,pixel);
  const expected=Object.fromEntries(keys.map(k=>[k,compartments[k].reduce((a,b)=>a+chord(b,source,pixel),0)])) as Record<Material,number>;
  const metric=Math.hypot(1,(x-sx)/sd,(y-sy)/sd), centered=Math.hypot(1,x/sd,y/sd);
  const mm=lengths(depth.depths,metric);
  maxMm=Math.max(maxMm,Math.abs(outer-depth.outer*metric),...keys.map(k=>Math.abs(expected[k]-mm[k])));
  assert.ok(Object.values(expected).reduce((a,b)=>a+b,0)<=outer+1e-8);
  if(outer>0)useful++;
  if(keys.every(k=>expected[k]>0))mixed++;
  if(compartments.organ.every(b=>chord(b,source,pixel)>0))gap++;
  for(const kvp of [60,85,125]) {
   const spectrum=chestSpectrum(kvp);
   const integrate=(o:number,m:Record<Material,number>)=>regionalRay(o,m.bone,m.muscle,Math.min(cortexMm,m.bone),spectrum,1,0,m);
   // Independently budget non-overlapping geometry. Gas consumes path but no attenuation.
   const fat=Math.max(0,outer-keys.reduce((sum,k)=>sum+expected[k],0));
   const shell=Math.min(cortexMm,expected.bone);
   const oracle=-Math.log(spectrum.reduce((sum,e)=>sum+e.weight*Math.exp(-(
    e.cortex*shell+.75*e.bone*(expected.bone-shell)+e.soft*(1.04*expected.organ+expected.muscle)+e.fat*fat
   )),0));
   const shearOnly=integrate(depth.outer*centered,lengths(depth.depths,centered));
   const beforeMix=integrate(depth.outer*metric,mm);
   maxTau=Math.max(maxTau,Math.abs(beforeMix-oracle));
   legacyMax=Math.max(legacyMax,Math.abs(integrate(old.outer*centered,lengths(old.depths,centered))-oracle));
   shearOnlyMax=Math.max(shearOnlyMax,Math.abs(shearOnly-oracle));
   afterMixMax=Math.max(afterMixMax,Math.abs(shearOnly*metric/centered-oracle));
  }
 }
 assert.ok(useful>500 && mixed>20 && gap>100,'Require inward paths, mixed materials and disconnected shells');
 assert.ok(maxMm<1e-7 && maxTau<1e-8);
 if(sx) assert.ok(legacyMax>.5 && shearOnlyMax>.01 && afterMixMax>1e-4,'Wrong geometry, wrong metric and post-mix correction must fail');
 else assert.ok(Math.max(legacyMax,shearOnlyMax,afterMixMax)<1e-8,'Centred focal spot remains unchanged');
 console.log({sx,sy,useful,mixed,gap,maxMm,maxTau,legacyMax,shearOnlyMax,afterMixMax});
}
