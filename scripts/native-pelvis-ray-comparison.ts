// Independent offline ray audit against the unsimplified same-source mesh.
import assert from 'node:assert/strict';
import {orientedMaterialIntervals,type DepthInterval} from '../src/core/projection-material-path';
import {receptorPoint} from '../src/core/room-surface-projection';

type Geometry=Parameters<typeof receptorPoint>[1];

function cast(surface:Float32Array,geo:Geometry,w:number,h:number){
 const buckets=Array<number[]|undefined>(w*h);
 const sid=geo.sidMm;
 for(let i=0;i<surface.length;i+=9){
  const a=i,b=i+3,c=i+6;
  const [px,py]=receptorPoint([surface[a],surface[a+1],surface[a+2]],geo);
  const [qx,qy]=receptorPoint([surface[b],surface[b+1],surface[b+2]],geo);
  const [rx,ry]=receptorPoint([surface[c],surface[c+1],surface[c+2]],geo);
  const ax=w/2+px,ay=h/2-py,bx=qx-px,by=py-qy,cx=rx-px,cy=py-ry,det=bx*cy-by*cx;
  if(Math.abs(det)<1e-12)continue;
  const bz=sid-surface[b+2],cz=sid-surface[c+2],az=sid-surface[a+2];
  assert.ok(Math.min(az,bz,cz)>0);
  const sign=Math.sign(det);
  for(let y=Math.max(0,Math.ceil(ay+Math.min(0,by,cy)-.5));y<=Math.min(h-1,Math.floor(ay+Math.max(0,by,cy)-.5));y++){
   for(let x=Math.max(0,Math.ceil(ax+Math.min(0,bx,cx)-.5));x<=Math.min(w-1,Math.floor(ax+Math.max(0,bx,cx)-.5));x++){
    const dx=x+.5-ax,dy=y+.5-ay,u=(dx*cy-dy*cx)/det,v=(bx*dy-by*dx)/det;
    if(u<0||v<0||u+v>1)continue;
    (buckets[y*w+x]??=[]).push(sid-1/((1-u-v)/az+u/bz+v/cz),sign);
   }
  }
 }
 return buckets;
}

const length=(intervals:DepthInterval[])=>intervals.reduce((sum,[a,b])=>sum+b-a,0);
const airBetween=(intervals:DepthInterval[])=>intervals.slice(1).map(([a],i)=>[intervals[i][1],a] as const);
const overlapMm=([a,b]:DepthInterval,solids:DepthInterval[])=>solids.reduce((mm,[c,d])=>mm+Math.max(0,Math.min(b,d)-Math.max(a,c)),0);
const q95=(xs:number[])=>xs.sort((a,b)=>a-b)[Math.floor(xs.length*.95)];

export function compareNativePelvisRays(reference:Float32Array,candidate:Float32Array,geo:Geometry,w:number,h:number){
 const a=cast(reference,geo,w,h),b=cast(candidate,geo,w,h);
 const lengths:number[]=[],gapIntrusions:number[]=[],endpoints:number[]=[];
 let union=0,silhouetteDifferences=0,unresolved=0,gapRays=0,unbridgedGapEnds=0,bridgedGaps=0,maxGapIntrusionMm=0;
 for(let i=0;i<a.length;i++){
  const p=a[i]?orientedMaterialIntervals(a[i]!):[],q=b[i]?orientedMaterialIntervals(b[i]!):[];
  if(!p||!q){unresolved++;continue;}
  const lp=length(p),lq=length(q);
  if(lp>0||lq>0)union++;
  if(!!lp!==!!lq)silhouetteDifferences++;
  if(lp>5)lengths.push(Math.abs(lp-lq));
  const apertures=airBetween(p).filter(([lo,hi])=>hi-lo>=10);
  if(apertures.length){
   gapRays++;
   if(!airBetween(q).some(([lo,hi])=>hi-lo>=1))unbridgedGapEnds++;
   for(const gap of apertures){
    // A tangential ray can stop clipping a neighbouring surface. That
    // removes a section endpoint, not the air. Count only new tissue
    // actually found inside the reference gap as an intrusion.
    const occupied=overlapMm(gap,q);
    gapIntrusions.push(occupied);
    if(occupied>=gap[1]-gap[0]-1)bridgedGaps++;
    maxGapIntrusionMm=Math.max(maxGapIntrusionMm,occupied);
   }
  }
  if(lp>5&&p.length===q.length)for(let j=0;j<p.length;j++)
   endpoints.push(Math.abs(p[j][0]-q[j][0]),Math.abs(p[j][1]-q[j][1]));
 }
 const result={union,silhouetteDifferences,unresolved,gapRays,unbridgedGapEnds,bridgedGaps,maxGapIntrusionMm,
  p95ThicknessMm:q95(lengths),maxThicknessMm:lengths.reduce((m,v)=>Math.max(m,v),0),
  p95EndpointMm:q95(endpoints),p95GapIntrusionMm:q95(gapIntrusions)};
 console.log('ray audit',result);
 assert.ok(union>30000&&silhouetteDifferences<union*.003&&unresolved<12);
 assert.ok(gapRays>100&&bridgedGaps===0&&maxGapIntrusionMm<8&&unbridgedGapEnds<gapRays*.01);
 assert.ok(result.p95ThicknessMm<1&&result.p95EndpointMm<.6&&result.p95GapIntrusionMm<1);
 return result;
}


// Same fixed native rows as the source connectivity audit, independent of
// orientation/collimator. A small offset resolves hits on triangulation edges.
export function nativeTransverseOpenings(reference:Float32Array,candidate:Float32Array){
 const rows=[{y:-102.99981,z:1100.00028,segments:3,minGap:24},{y:-84.99981,z:600.00028,segments:2,minGap:11}];
 const intersections=(surface:Float32Array,y:number,z:number)=>{
  const hits:number[]=[];
  for(let i=0;i<surface.length;i+=9){
   const dy=y-surface[i+1],dz=z-surface[i+2],uy=surface[i+4]-surface[i+1],uz=surface[i+5]-surface[i+2],vy=surface[i+7]-surface[i+1],vz=surface[i+8]-surface[i+2];
   const det=uy*vz-uz*vy;if(Math.abs(det)<1e-10)continue;
   const u=(dy*vz-dz*vy)/det,v=(uy*dz-uz*dy)/det;
   if(u<0||v<0||u+v>1)continue;
   hits.push(surface[i]+(surface[i+3]-surface[i])*u+(surface[i+6]-surface[i])*v,Math.sign(det));
  }
  const spans=orientedMaterialIntervals(hits);
  assert.ok(spans);
  return spans;
 };
 return rows.map(({y,z,segments,minGap})=>{
  const a=intersections(reference,y,z),b=intersections(candidate,y,z);
  assert.equal(a.length,segments);
  assert.equal(b.length,segments);
  const gaps=(spans:DepthInterval[])=>spans.slice(1).map(([x],i)=>x-spans[i][1]);
  const before=gaps(a),after=gaps(b);
  assert.ok(after.every((mm,i)=>mm>=minGap&&Math.abs(mm-before[i])<.65));
  return {y,z,before,after};
 });
}
