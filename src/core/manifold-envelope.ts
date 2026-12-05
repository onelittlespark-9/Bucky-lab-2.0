type Vec3=[number,number,number];
const corners:Vec3[]=Array.from({length:8},(_,i)=>[i&1,(i>>1)&1,i>>2]);
const tetrahedra=[[0,1,3,7],[0,3,2,7],[0,2,6,7],[0,6,4,7],[0,4,5,7],[0,5,1,7]];
const ramp=(v:number)=>Math.max(0,Math.min(1,v));

/** Interpolate the closed source mask and locally soften the joint transition.
 * No box, disconnected second skin or attachment between different datasets. */
export function manifoldJointEnvelope(solid:Uint8Array,[nx,ny,nz]:Vec3,origin:number[],step:number,joint:Vec3){
 const plane=nx*ny,strides=[1,nx,plane],n=solid.length;
 function lowPass(field:Float32Array){
  for(const d of strides){
   const next=new Float32Array(n);
   for(let z=1;z<nz-1;z++)for(let y=1;y<ny-1;y++)for(let x=1;x<nx-1;x++){
    const i=z*plane+y*nx+x;next[i]=.25*(field[i-d]+2*field[i]+field[i+d]);
   }
   field=next;
  }
  return field;
 }
 const base=lowPass(Float32Array.from(solid)),jointField=lowPass(lowPass(base));
 const field=new Float32Array(n);
 for(let z=1;z<nz-1;z++)for(let y=1;y<ny-1;y++)for(let x=1;x<nx-1;x++){
  const i=z*plane+y*nx+x;
  // Leave the forefoot and its narrow spaces on the mild filter. Larger
  // changes are restricted to the envelope surrounding the ankle hinge.
  const r=Math.hypot((origin[0]+x*step-joint[0])*.8,origin[1]+y*step-joint[1],origin[2]+z*step-joint[2]);
  const t=ramp((66-r)/35);
  field[i]=base[i]+(jointField[i]-base[i])*t*t*(3-2*t);
 }
 const points:number[]=[],iso=.465731,offsets=corners.map(([x,y,z])=>z*plane+y*nx+x);
 for(let z=0;z<nz-1;z++)for(let y=0;y<ny-1;y++)for(let x=0;x<nx-1;x++){
  const i=z*plane+y*nx+x;
  const sign=offsets.reduce((mask,v,k)=>mask|(Number(field[i+v]>=iso)<<k),0);
  if(!sign||sign===255)continue;
  const edge=(a:number,b:number):Vec3=>{
   // Canonical order across cells so the two computed edge points coincide.
   if(a>b)[a,b]=[b,a];
   const u=field[i+offsets[a]],v=field[i+offsets[b]],t=(iso-u)/(v-u),p=corners[a],q=corners[b];
   return [origin[0]+(x+p[0]+(q[0]-p[0])*t)*step,origin[1]+(y+p[1]+(q[1]-p[1])*t)*step,origin[2]+(z+p[2]+(q[2]-p[2])*t)*step];
  };
  for(const tet of tetrahedra){
   const inside=tet.filter(k=>sign&(1<<k)),outside=tet.filter(k=>!(sign&(1<<k)));
   if(!inside.length||!outside.length)continue;
   const [inPoint,outPoint]=[corners[inside[0]],corners[outside[0]]];
   function emit(a:Vec3,b:Vec3,c:Vec3){
    const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
    const facing=(uy*vz-uz*vy)*(outPoint[0]-inPoint[0])+(uz*vx-ux*vz)*(outPoint[1]-inPoint[1])+(ux*vy-uy*vx)*(outPoint[2]-inPoint[2]);
    points.push(...a,...(facing>0?b:c),...(facing>0?c:b));
   }
   if(inside.length===1){const [a]=inside;emit(edge(a,outside[0]),edge(a,outside[1]),edge(a,outside[2]));}
   else if(inside.length===3){const [a]=outside;emit(edge(a,inside[0]),edge(a,inside[1]),edge(a,inside[2]));}
   else{
    const [a,b]=inside,[c,d]=outside,p=edge(a,c),q=edge(a,d),r=edge(b,d),s=edge(b,c);
    emit(p,q,r);emit(p,r,s);
   }
  }
 }
 if(!points.length)throw Error('Empty interpolated joint envelope');
 return Float32Array.from(points);
}
