// Research only. Source skin is a thin anatomical tissue, not a solid patient
// envelope. Recover the region enclosed by its sectional contours, retaining
// open space between independent body parts such as the thighs and hands.
import assert from 'node:assert/strict';
import type {RegionalMesh} from '../src/core/regional-mesh';
import {interpolateClosedEnvelope} from '../src/core/manifold-envelope';
import type {DepthInterval} from '../src/core/projection-material-path';
const step=2,origin=[-346,-300,-158],nx=347,nz=159,ny=301;
const plane=nx*nz,offset=(y:number)=>y*plane;
const at=(x:number,z:number)=>z*nx+x;
export function derivePelvisSkinInterior(m:RegionalMesh){
 const skin=m.registration?.materials?.indexOf('envelope');
 assert.ok(skin!==undefined&&skin>=0);
 const boundary=new Uint8Array(nx*ny*nz);
 for(let i=0;i<m.layers.length;i++)if(m.layers[i]===skin){
  const points=[0,3,6].map(j=>Array.from(m.positions.subarray(i*9+j,i*9+j+3)));
  for(let j=Math.max(0,Math.ceil((Math.min(...points.map(p=>p[1]))-origin[1])/step));j<ny&&origin[1]+j*step<Math.max(...points.map(p=>p[1]));j++){
   const y=origin[1]+j*step,cuts:number[][]=[];
   for(let k=0;k<3;k++){
    const a=points[k],b=points[(k+1)%3];
    if((a[1]<=y)===(b[1]<=y))continue;
    const f=(y-a[1])/(b[1]-a[1]);
    cuts.push([a[0]+f*(b[0]-a[0]),a[2]+f*(b[2]-a[2])]);
   }
   assert.equal(cuts.length,2);
   const [a,b]=cuts,n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/(step*.35)));
   for(let k=0;k<=n;k++){
    const x=Math.round((a[0]+k/n*(b[0]-a[0])-origin[0])/step);
    const z=Math.round((a[1]+k/n*(b[1]-a[1])-origin[2])/step);
    assert.ok(x>0&&x<nx-1&&z>0&&z<nz-1,'Optical contour must remain within the padded plane');
    boundary[offset(j)+at(x,z)]=1;
   }
  }
 }
 const occupancy=new Uint8Array(boundary.length),queue=new Int32Array(plane),outside=new Uint8Array(plane);
 for(let y=0;y<ny;y++){
  const base=offset(y);
  outside.fill(0);
  let read=0,write=1;queue[0]=0;outside[0]=1;
  const visit=(i:number)=>{if(!outside[i]&&!boundary[base+i]){outside[i]=1;queue[write++]=i;}};
  while(read<write){
   const i=queue[read++],x=i%nx,z=Math.floor(i/nx);
   if(x>0)visit(i-1);if(x<nx-1)visit(i+1);if(z>0)visit(i-nx);if(z<nz-1)visit(i+nx);
  }
  for(let i=0;i<plane;i++)occupancy[base+i]=1-outside[i];
 }
 const sample=(x:number,y:number,z:number)=>{
  const fx=(x-origin[0])/step,fy=(y-origin[1])/step,fz=(z-origin[2])/step;
  const i=Math.floor(fx),j=Math.floor(fy),k=Math.floor(fz);
  if(i<0||i>=nx-1||j<0||j>=ny-1||k<0||k>=nz-1)return 0;
  const u=fx-i,v=fy-j,w=fz-k,n=offset(j)+at(i,k);
  const a=occupancy[n]*(1-u)+occupancy[n+1]*u,b=occupancy[n+nx]*(1-u)+occupancy[n+nx+1]*u;
  const c=occupancy[n+plane]*(1-u)+occupancy[n+plane+1]*u,d=occupancy[n+plane+nx]*(1-u)+occupancy[n+plane+nx+1]*u;
  return (a*(1-w)+b*w)*(1-v)+(c*(1-w)+d*w)*v;
 };
 const contains=(x:number,y:number,z:number)=>sample(x,y,z)>=.5;
 // Prove the reconstruction retains actual gaps instead of building an
 // outermost chord between the hips, limbs or the width of the model.
 assert.ok(contains(0,0,0),'Pelvic midline must have enclosed tissue');
 assert.ok(contains(-90,-195,-25)&&contains(90,-195,-25),'Both thighs must remain filled');
 assert.ok(!contains(0,-195,-25),'Midline air between the thighs must remain open');
 return {surface(){
  // The extreme rows are artificial caps outside the study field. Never
  // make those rows part of a claimed whole-body or clinical result.
  // The dense 2 mm occupancy remains the independent ray reference.
  // Decimate only the candidate lattice; blend immediate neighbouring
  // samples to reduce phase-dependent steps on diagonals.
  const X=(nx+1)/2,Y=(ny+1)/2,Z=(nz+1)/2;
  const dims:[number,number,number]=[X,Y,Z],field=new Float32Array(X*Y*Z);
  for(let z=1;z<Z-1;z++)for(let y=1;y<Y-1;y++)for(let x=1;x<X-1;x++){
   const i=offset(y*2)+at(x*2,z*2);
   field[(z*Y+y)*X+x]=(6*occupancy[i]+occupancy[i-nx]+occupancy[i+nx]+occupancy[i-1]+occupancy[i+1]+occupancy[i-plane]+occupancy[i+plane])/12;
  }
  return interpolateClosedEnvelope(field,dims,origin,step*2);
 },ray(dx:number,dy:number,tan:number,sid:number,angle:number,support:number,shiftX:number,shiftY:number):DepthInterval[]{
  const a=Math.cos(angle*Math.PI/180),b=Math.sin(angle*Math.PI/180);
  const path:DepthInterval[]=[];
  let start=NaN,last=0;
  // Also trace behind the receptor to expose support errors in the
  // candidate pose. The attenuation budget clips that part out.
  const bound=Math.abs(a)*158+Math.abs(b)*346+4;
  for(let z=Math.floor(support-bound);z<=Math.ceil(support+bound);z++){
   const x=dx*(sid-z)/sid-shiftX,y=dy*(sid-z)/sid-z*tan-shiftY,rel=z-support;
   const q=sample(x*a+rel*b,y,-x*b+rel*a);
   const occupied=q>=.5,was=last>=.5;
   if(occupied!==was){
    const crossing=z-1+(.5-last)/(q-last);
    if(occupied)start=crossing;
    else{path.push([start,crossing]);start=NaN;}
   }
   last=q;
  }
  assert.ok(Number.isNaN(start),'Ray did not leave the bounded research volume');
  return path;
 }};
}
