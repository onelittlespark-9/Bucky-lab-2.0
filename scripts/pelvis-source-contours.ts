// Dev review only. Sample the actual triangle contours in millimetres, not
// the quantised occupancy used as the independent acquisition control.
import assert from 'node:assert/strict';
import {interpolateClosedEnvelope} from '../src/core/manifold-envelope';
import type {RegionalMesh} from '../src/core/regional-mesh';
type Point=[number,number];
type Segment=[Point,Point];
const step=4,x0=-346,z0=-158,y0=-299.625;
const X=174,Y=151,Z=80,plane=X*Y;
const band=14,iso=.465731;
export function fromNativeContours(model:RegionalMesh){
 const skin=model.registration?.materials?.indexOf('envelope');
 assert.ok(skin!==undefined&&skin>=0);
 const cuts=Array.from({length:Y},()=>[] as Segment[]);
 for(let i=0;i<model.layers.length;i++)if(model.layers[i]===skin){
  const points=[0,3,6].map(j=>model.positions.subarray(i*9+j,i*9+j+3));
  const lo=Math.max(1,Math.ceil((Math.min(...points.map(v=>v[1]))-y0)/step));
  const hi=Math.min(Y-2,Math.floor((Math.max(...points.map(v=>v[1]))-y0)/step));
  for(let j=lo;j<=hi;j++){
   const y=y0+j*step,segment:Point[]=[];
   for(let k=0;k<3;k++){
    let a=points[k],b=points[(k+1)%3];
    if((a[1]<=y)===(b[1]<=y))continue;
    if(a[1]>b[1])[a,b]=[b,a];
    const f=(y-a[1])/(b[1]-a[1]);segment.push([a[0]+(b[0]-a[0])*f,a[2]+(b[2]-a[2])*f]);
   }
   if(segment.length===2)cuts[j].push([segment[0],segment[1]]);
  }
 }
 let loopsTotal=0,nestedTotal=0,maxClosedSeamMm=0,closedSeams=0;
 const signed=new Float32Array(X*Y*Z).fill(-band);
 for(let y=1;y<Y-1;y++){
  const {loops,closedSeamMm}=closedLoops(cuts[y],y);
  if(closedSeamMm){closedSeams++;maxClosedSeamMm=Math.max(maxClosedSeamMm,closedSeamMm);}
  const outer=loops.filter((p,i)=>!loops.some((q,j)=>j<i&&inside(p[0],q)));
  assert.ok(outer.length>0,'No source contour at plane '+y);
  loopsTotal+=loops.length;nestedTotal+=loops.length-outer.length;
  const dist=new Float32Array(X*Z).fill(band),mask=new Uint8Array(X*Z);
  for(const loop of outer){
   for(let k=0;k<loop.length;k++){
    const a=loop[k],b=loop[(k+1)%loop.length],vx=b[0]-a[0],vz=b[1]-a[1],len=vx*vx+vz*vz;
    const lx=Math.max(1,Math.floor((Math.min(a[0],b[0])-band-x0)/step)),hx=Math.min(X-2,Math.ceil((Math.max(a[0],b[0])+band-x0)/step));
    const lz=Math.max(1,Math.floor((Math.min(a[1],b[1])-band-z0)/step)),hz=Math.min(Z-2,Math.ceil((Math.max(a[1],b[1])+band-z0)/step));
    for(let z=lz;z<=hz;z++)for(let x=lx;x<=hx;x++){
     const dx=x0+x*step-a[0],dz=z0+z*step-a[1],t=Math.max(0,Math.min(1,(dx*vx+dz*vz)/len));
     dist[z*X+x]=Math.min(dist[z*X+x],Math.hypot(dx-t*vx,dz-t*vz));
    }
   }
   for(let z=1;z<Z-1;z++){
    const zz=z0+z*step,roots:number[]=[];
    for(let k=0;k<loop.length;k++){
     const a=loop[k],b=loop[(k+1)%loop.length];
     if((a[1]>zz)!==(b[1]>zz))roots.push(a[0]+(b[0]-a[0])*(zz-a[1])/(b[1]-a[1]));
    }
    roots.sort((a,b)=>a-b);
    assert.equal(roots.length%2,0,'Unpaired crossing on closed source contour');
    for(let k=0;k<roots.length;k+=2){
     const start=Math.max(1,Math.ceil((roots[k]-x0)/step)),end=Math.min(X-2,Math.floor((roots[k+1]-x0)/step));
     for(let x=start;x<=end;x++)mask[z*X+x]=1;
    }
   }
  }
  for(let z=1;z<Z-1;z++)for(let x=1;x<X-1;x++)signed[z*plane+y*X+x]=dist[z*X+x]*(mask[z*X+x]?1:-1);
 }
 const field=new Float32Array(signed.length);
 for(let z=1;z<Z-1;z++)for(let y=1;y<Y-1;y++)for(let x=1;x<X-1;x++){
  const i=z*plane+y*X+x,nearCut=y<3||y>Y-4;
  const d=nearCut?signed[i]:(signed[i-X]+6*signed[i]+signed[i+X])/8;
  // Reconcile the native contour with the partially occupied 2 mm
  // reference cells. This bounded allowance is not measured skin thickness.
  field[i]=iso+(d+1.2)/(2*band);
 }
 return {surface:interpolateClosedEnvelope(field,[X,Y,Z],[x0,y0,z0],step),contourStats:{planes:Y-2,loops:loopsTotal,discardedNestedSkinLoops:nestedTotal,closedSeams,maxClosedSeamMm}};
}
function closedLoops(segments:Segment[],planeIndex:number){
 const points:Point[]=[],adj:number[][]=[],bins=new Map<string,number[]>(),edges=new Set<string>();
 // Only absorb floating-point differences in two evaluations of a shared
 // edge. This tolerance must not close anatomical gaps or missing contours.
 const epsilon=.003;
 const id=(p:Point)=>{
  const u=Math.floor(p[0]/epsilon),v=Math.floor(p[1]/epsilon);
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(const k of bins.get((u+a)+','+(v+b))??[])
   if(Math.hypot(p[0]-points[k][0],p[1]-points[k][1])<epsilon)return k;
  const k=points.length,key=u+','+v;points.push(p);adj.push([]);bins.set(key,[...(bins.get(key)??[]),k]);return k;
 };
 for(const [a,b] of segments){
  const i=id(a),j=id(b);if(i===j)continue;
  const key=Math.min(i,j)+','+Math.max(i,j);if(edges.has(key))continue;
  edges.add(key);adj[i].push(j);adj[j].push(i);
 }
 const dangling=adj.flatMap((a,i)=>a.length===1?[i]:[]);
 let closedSeamMm=0;
 if(dangling.length===2){
  const [a,b]=dangling,d=Math.hypot(points[a][0]-points[b][0],points[a][1]-points[b][1]);
  // The native source has one microscopic seam. This bound is more than
  // sixty times smaller than a candidate cell; wider gaps are not closed.
  if(d<.06){adj[a].push(b);adj[b].push(a);closedSeamMm=d;}
 }
 assert.ok(adj.every(a=>a.length===2||a.length===0),'Non-closed atlas contours at slab '+planeIndex+'; unmatched '+JSON.stringify(dangling.map(i=>points[i])));
 const used=new Uint8Array(points.length),loops:Point[][]=[];
 for(let i=0;i<points.length;i++)if(!used[i]&&adj[i].length){
  const loop=[],seed=i;let k=i,previous=-1;
  do{
   assert.ok(!used[k],'Contour repeats a noninitial node');
   used[k]=1;loop.push(points[k]);
   const next=adj[k].find(v=>v!==previous)!;previous=k;k=next;
  }while(k!==seed);
  assert.ok(loop.length>2);loops.push(loop);
 }
 const area=(p:Point[])=>Math.abs(p.reduce((sum,[x,z],i)=>{const [a,b]=p[(i+1)%p.length];return sum+x*b-z*a;},0));
 return {loops:loops.sort((a,b)=>area(b)-area(a)),closedSeamMm};
}
function inside([x,z]:Point,p:Point[]){
 let on=false;
 for(let i=0,j=p.length-1;i<p.length;j=i++){
  const [a,b]=p[i],[c,d]=p[j];
  if((b>z)!==(d>z)&&x<a+(c-a)*(z-b)/(d-b))on=!on;
 }
 return on;
}
