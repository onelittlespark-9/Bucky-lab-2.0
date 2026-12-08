// Offline review. Never used as a fallback for a routed teaching exposure.
import assert from 'node:assert/strict';
import {orientedMaterialIntervals,type DepthInterval} from '../src/core/projection-material-path';
import {regionalRay,chestSpectrum} from '../src/core/chest-physics';
import {simulateDetector} from '../src/core/detector-physics';
import {processRegionalImage,REGION_PROFILES} from '../src/core/regional-image';
import type {ElbowSettings,PosedElbow} from '../src/core/mesh-elbow';
import type {MaterialLengths} from '../src/core/regional-materials';

export function auditPelvisPaths(pose:PosedElbow,settings:ElbowSettings,w:number,h:number,filledBody?:{ray(dx:number,dy:number,tan:number,sid:number):DepthInterval[]},recordBones=false){
 const sid=settings.sidCm!*10,tan=Math.tan((settings.tubeAngleDeg??0)*Math.PI/180);
 const {positions,layers,regionalEnvelopeLayer:skin,boneCount}=pose;
 assert.ok(skin!==undefined&&boneCount===4&&settings.detector&&sid>0);
 assert.ok(settings.field.x===0&&settings.field.y===0&&settings.field.width===w&&settings.field.height===h,'Audit expects a fully open receptor');
 const maxLayer=Math.max(...new Set(layers)),N=w*h;
 const crossings=Array.from({length:maxLayer+1},()=>Array<number[]|undefined>(N));
 for(let i=0;i<layers.length;i++){
  const out=crossings[layers[i]],o=i*9;
  const [a,b,c]=[o,o+3,o+6].map(j=>{
   const z=positions[j+2],m=sid/(sid-z);
   assert.ok(sid-z>1,'Anatomy must be beyond source');
   return [w/2+positions[j]*m,h/2-(positions[j+1]+z*tan)*m,z];
  });
  const bx=b[0]-a[0],by=b[1]-a[1],cx=c[0]-a[0],cy=c[1]-a[1],det=bx*cy-by*cx;
  if(Math.abs(det)<1e-8)continue;
  const sign=Math.sign(det);
  const x0=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))), x1=Math.min(w-1,Math.ceil(Math.max(a[0],b[0],c[0])));
  const y0=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))), y1=Math.min(h-1,Math.ceil(Math.max(a[1],b[1],c[1])));
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
   const dx=x+.5-a[0],dy=y+.5-a[1],u=(dx*cy-dy*cx)/det,v=(bx*dy-by*dx)/det;
   if(u<0||v<0||u+v>1)continue;
   const z=sid-1/((1-u-v)/(sid-a[2])+u/(sid-b[2])+v/(sid-c[2]));
   (out[y*w+x]??=[]).push(z,sign);
  }
 }
 const length=(intervals:readonly DepthInterval[])=>intervals.reduce((sum,[a,b])=>sum+b-a,0);
 const inside=(intervals:readonly DepthInterval[],body:readonly DepthInterval[])=>intervals.reduce((sum,[a,b])=>sum+body.reduce((l,[c,d])=>l+Math.max(0,Math.min(b,d)-Math.max(a,c)),0),0);
 const lineIntegral=new Float32Array(N),envelopeMap=new Float32Array(N),field=new Uint8Array(N).fill(1);
 const spectral=chestSpectrum(settings.kVp),background=REGION_PROFILES.Pelvis.softFraction;
 const stats={skinRays:0,unclosedSkinRays:0,independentRayRecoveries:0,disjointSkinRays:0,skinSignedMismatch:0,maxBridgedAirMm:0,bodyBehindDetectorRays:0,maxBodyBehindDetectorMm:0,boneRays:0,boneWithoutBodyRays:0,boneOutsideBodyRays:0,maxBoneOutsideBodyMm:0,unclosedTissueRays:0};
 const bonePaths=recordBones?Array.from({length:boneCount},()=>new Float32Array(N)):null;
 const byLayer=Array.from({length:crossings.length},()=>({unclosed:0,outside:0,maxOutsideMm:0}));
 let worstGap:{pixel:number;intervals:DepthInterval[]}|undefined;
 for(let i=0;i<N;i++){
  const skinHits=crossings[skin][i];
  let body=skinHits?orientedMaterialIntervals(skinHits):[];
  if(skinHits)stats.skinRays++;
  if(!body&&!filledBody){
   // Numerical ties at a projected triangle edge are not a physical
   // opening. Retry an independently intersected ray at the same pixel.
   const independent=directRayHits(i,pose,skin,w,h,sid,tan);
   body=orientedMaterialIntervals(independent)??unmergedIntervals(independent);
   if(body?.length)stats.independentRayRecoveries++;

  }
  if(!body)stats.unclosedSkinRays++;
  const raw=filledBody?filledBody.ray(i%w+.5-w/2,h/2-Math.floor(i/w)-.5,tan,sid):body??[];
  if(raw[0]?.[0]<0){
   stats.maxBodyBehindDetectorMm=Math.max(stats.maxBodyBehindDetectorMm,-raw[0][0]);
   stats.bodyBehindDetectorRays++;
  }
  const resolved=filledBody?raw.filter(([,b])=>b>0).map(([a,b])=>[Math.max(0,a),b] as DepthInterval):raw;
  const bodyLength=length(resolved);
  envelopeMap[i]=bodyLength;
  if(skinHits&&body&&!filledBody){
   let signed=0;for(let j=0;j<skinHits.length;j+=2)signed+=skinHits[j]*skinHits[j+1];
   if(Math.abs(Math.abs(signed)-bodyLength)>.02)stats.skinSignedMismatch++;
  }
  if(resolved.length>1){
   stats.disjointSkinRays++;
   const gap=resolved[resolved.length-1][1]-resolved[0][0]-bodyLength;
   if(gap>stats.maxBridgedAirMm){stats.maxBridgedAirMm=gap;worstGap={pixel:i,intervals:resolved};}
  }
  let cortex=0,bone=0,boneOutside=0,hasBone=false;
  const materials:MaterialLengths={};
  for(let l=0;l<crossings.length;l++){
   if(l===skin)continue;
   const hits=crossings[l][i];
   if(!hits)continue;
   if(l<boneCount)hasBone=true;
   const intervals=orientedMaterialIntervals(hits);
   if(!intervals){stats.unclosedTissueRays++;byLayer[l].unclosed++;continue;}
   const clipped=inside(intervals,resolved),outside=length(intervals)-clipped,mat=pose.regionalMaterials![l];
   if(outside>.1){byLayer[l].outside++;byLayer[l].maxOutsideMm=Math.max(byLayer[l].maxOutsideMm,outside);}
   materials[mat]=(materials[mat]??0)+clipped;
   if(l<boneCount){bone+=clipped;boneOutside+=outside;cortex+=Math.min(clipped,3);if(bonePaths)bonePaths[l][i]=clipped;}
  }
  if(hasBone){
   stats.boneRays++;
   if(!bodyLength)stats.boneWithoutBodyRays++;
   if(boneOutside>.1)stats.boneOutsideBodyRays++;
   stats.maxBoneOutsideBodyMm=Math.max(stats.maxBoneOutsideBodyMm,boneOutside);
  }
  if(bodyLength){
   const obliquity=Math.hypot(1,(i%w+.5-w/2)/sid,(h/2-Math.floor(i/w)-.5)/sid+tan);
   lineIntegral[i]=regionalRay(bodyLength,bone,0,cortex,spectral,obliquity,background,materials);
  }
 }
 assert.ok(worstGap,'The source must present at least one separated-body ray at this angle');
 const validatedGap=filledBody?null:checkRay(worstGap.pixel,pose,skin,w,h,sid,tan,worstGap.intervals);
 const detector=simulateDetector(lineIntegral,field,w,h,{...settings.detector,incidentCounts:Math.max(1,14000*settings.mAs/3*Math.pow(180/(settings.sidCm??180),2)*Math.pow(settings.kVp/100,1.5))});
 return {stats,byLayer,validatedGap,radiograph:processRegionalImage('Pelvis',detector.displayLine,lineIntegral,field,w,h,detector.expectedLine),lineIntegral,envelopeMap,bonePaths};
}

// Use direct ray/triangle intersection as a second calculation on the ray
// with the widest gap. Not another screen-space interpolation of its roots.
function directRayHits(i:number,pose:PosedElbow,skin:number,w:number,h:number,sid:number,tan:number){
 const source=[0,-sid*tan,sid],d=[i%w+.5-w/2,h/2-Math.floor(i/w)-.5-source[1],-sid];
 const sub=(a:number[],b:number[])=>a.map((v,i)=>v-b[i]);
 const cross=(a:number[],b:number[])=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const dot=(a:number[],b:number[])=>a.reduce((sum,v,i)=>sum+v*b[i],0);
 const hits:number[]=[];
 for(let t=0;t<pose.layers.length;t++){
  if(pose.layers[t]!==skin)continue;
  const A=Array.from(pose.positions.subarray(t*9,t*9+3));
  const B=sub(Array.from(pose.positions.subarray(t*9+3,t*9+6)),A),C=sub(Array.from(pose.positions.subarray(t*9+6,t*9+9)),A);
  const p=cross(d,C),q0=dot(B,p);
  if(Math.abs(q0)<1e-8)continue;
  const s=sub(source,A),u=dot(s,p)/q0;
  if(u<0||u>1)continue;
  const q=cross(s,B),v=dot(d,q)/q0;
  if(v<0||u+v>1)continue;
  const frac=dot(C,q)/q0;
  // Match the full line beyond the focal spot, even below the receptor.
  if(frac>=0)hits.push(sid*(1-frac),Math.sign(q0));
 }
 return hits;
}
function checkRay(i:number,pose:PosedElbow,skin:number,w:number,h:number,sid:number,tan:number,expected:DepthInterval[]){
 const actual=orientedMaterialIntervals(directRayHits(i,pose,skin,w,h,sid,tan));
 assert.ok(actual);
 assert.equal(actual.length,expected.length);
 assert.ok(actual.every((p,j)=>p.every((z,k)=>Math.abs(z-expected[j][k])<.001)),'Direct ray calculation must match the discrete screen intersections');
 return {x:i%w,y:Math.floor(i/w),intervals:actual};
}

// Pinching together sub-micron neighbouring roots is safe for most meshes,
// but a grazing ray can contain several distinct oriented roots in that
// bin. Preserve their multiplicity when independently confirmed.
function unmergedIntervals(hits:number[]):DepthInterval[]|null{
 const roots=Array.from({length:hits.length/2},(_,i)=>[hits[i*2],hits[i*2+1]]).sort((a,b)=>a[0]-b[0]);
 const intervals:DepthInterval[]=[];
 let start=0,winding=0;
 for(const [z,sign] of roots){
  const next=winding+sign;
  if(!winding&&next)start=z;
  if(winding&&!next&&z>start)intervals.push([start,z]);
  winding=next;
 }
 return winding?null:intervals;
}
