type Vec3=[number,number,number];
const corners:Vec3[]=Array.from({length:8},(_,i)=>[i&1,(i>>1)&1,i>>2]);
const tetrahedra=[[0,1,3,7],[0,3,2,7],[0,2,6,7],[0,6,4,7],[0,4,5,7],[0,5,1,7]];
const ramp=(v:number)=>Math.max(0,Math.min(1,v));

/** Interpolate the closed source mask and locally soften the joint transition.
 * No box, disconnected second skin or attachment between different datasets. */
export function manifoldJointEnvelope(solid:Uint8Array,[nx,ny,nz]:Vec3,origin:number[],step:number,joint:Vec3){
 const dims:Vec3=[nx,ny,nz],plane=nx*ny,n=solid.length;
 // The gap between proximal calf components is an artifact of deriving
 // skin from individual muscles/tendons. Close only short gaps in cross-
 // sections well up the calf, not between toes or across the ankle joint.
 const supported=solid.slice(),disk:Vec3[]=[];
 const extent=Math.ceil(15/step);
 for(let z=-extent;z<=extent;z++)for(let x=-extent;x<=extent;x++)
  if(Math.hypot(x*step,z*step)<=15)disk.push([x,0,z]);
 const dilated=new Uint8Array(nx*nz);
 for(let y=1;y<ny-1;y++){
  const distance=origin[1]+y*step-joint[1];
  if(distance<85)continue;
  const radius=15*ramp((distance-85)/25);
  const offsets=disk.filter(([x,,z])=>Math.hypot(x*step,z*step)<=radius).map(([x,,z])=>z*nx+x);
  dilated.fill(0);
  for(let z=extent;z<nz-extent;z++)for(let x=extent;x<nx-extent;x++){
   const i=z*plane+y*nx+x,j=z*nx+x;
   if(!solid[i])continue;
   for(const d of offsets)dilated[j+d]=1;
  }
  for(let z=extent;z<nz-extent;z++)for(let x=extent;x<nx-extent;x++){
   const j=z*nx+x,i=z*plane+y*nx+x;
   if(!solid[i]&&offsets.every(d=>dilated[j+d]))supported[i]=1;
  }
 }
 // A repaired outer wall can enclose a previous fissure. Flood from
 // outside again so no closed internal skin sheet is emitted.
 const outside=new Uint8Array(n),queue=new Int32Array(n);let head=0,tail=1;outside[0]=1;
 while(head<tail){
  const i=queue[head++],x=i%nx,y=Math.floor(i/nx)%ny,z=Math.floor(i/plane);
  const visit=(j:number)=>{if(!supported[j]&&!outside[j]){outside[j]=1;queue[tail++]=j;}};
  if(x>0)visit(i-1);if(x<nx-1)visit(i+1);
  if(y>0)visit(i-nx);if(y<ny-1)visit(i+nx);
  if(z>0)visit(i-plane);if(z<nz-1)visit(i+plane);
 }
 const base=lowPass(Float32Array.from(outside,v=>1-v),dims),jointField=lowPass(lowPass(base,dims),dims);
 // The proximal calf is reconstructed from many adjacent muscle surfaces.
 // Suppress the small ridges in their voxelised union without rounding the
 // malleoli, heel or toes. Reuse the joint filter, not extra passes that
 // can erode a thin calf bridge into a through-hole.
 const field=new Float32Array(n);
 for(let z=1;z<nz-1;z++)for(let y=1;y<ny-1;y++)for(let x=1;x<nx-1;x++){
  const i=z*plane+y*nx+x;
  // Leave the forefoot and its narrow spaces on the mild filter. Larger
  // changes are restricted to the envelope surrounding the ankle hinge.
  const r=Math.hypot((origin[0]+x*step-joint[0])*.8,origin[1]+y*step-joint[1],origin[2]+z*step-joint[2]);
  const t=ramp((66-r)/35);
  const local=base[i]+(jointField[i]-base[i])*t*t*(3-2*t);
  const calf=ramp((origin[1]+y*step-joint[1]-46)/34);
  field[i]=local+(jointField[i]-local)*calf*calf*(3-2*calf);
 }
 return interpolateClosedEnvelope(field,[nx,ny,nz],origin,step);
}

function lowPass(field:Float32Array,[nx,ny,nz]:Vec3){
 const plane=nx*ny;
 for(const d of [1,nx,plane]){
  const next=new Float32Array(field.length);
  for(let z=1;z<nz-1;z++)for(let y=1;y<ny-1;y++)for(let x=1;x<nx-1;x++){
   const i=z*plane+y*nx+x;
   next[i]=.25*(field[i-d]+2*field[i]+field[i+d]);
  }
  field=next;
 }
 return field;
}

/** Close narrow gaps between calf muscle groups in the packed foot frame.
 * Native superior is +Z here (unlike the separate ankle mesh). The source
 * fork in the proximal calf is not a toe opening: leave the entire
 * hindfoot/forefoot and distal ankle outside this optional operation. */
export function fillProximalFootCalf(solid:Uint8Array,[nx,ny,nz]:Vec3,origin:number[],step:number,ankleZ:number){
 const supported=solid.slice(),plane=nx*ny,extent=Math.ceil(12/step),dilated=new Uint8Array(plane);
 for(let z=1;z<nz-1;z++){
  const height=origin[2]+z*step-ankleZ;
  const radius=12*ramp((height-85)/30);
  if(radius<step)continue;
  const offsets:number[]=[];
  for(let y=-extent;y<=extent;y++)for(let x=-extent;x<=extent;x++)
   if(Math.hypot(x*step,y*step)<=radius)offsets.push(y*nx+x);
  const base=z*plane;
  dilated.fill(0);
  for(let y=extent;y<ny-extent;y++)for(let x=extent;x<nx-extent;x++){
   const i=y*nx+x;
   if(solid[base+i])for(const d of offsets)dilated[i+d]=1;
  }
  for(let y=extent;y<ny-extent;y++)for(let x=extent;x<nx-extent;x++){
   const i=y*nx+x;
   if(!solid[base+i]&&offsets.every(d=>dilated[i+d]))supported[base+i]=1;
  }
 }
 return supported;
}

const iso=.465731;

/** Reconstruct the envelope from the registered muscle/bone mask. Eliminate
 * enclosed skin sheets without closing exterior gaps such as axilla or thigh. */
export function manifoldRegionalEnvelope(solid:Uint8Array,occupied:Uint8Array,dims:Vec3,origin:number[],step:number,
 {midlineX,boneSupport}:{midlineX?:number;boneSupport?:Uint8Array}){
 const [nx,ny,nz]=dims,plane=nx*ny;
 const field=lowPass(lowPass(Float32Array.from(solid),dims),dims);
 if(boneSupport){
  const padded=Float32Array.from(boneSupport);
  for(let i=0;i<boneSupport.length;i++)if(boneSupport[i])
   for(const d of [-1,1,-nx,nx,-plane,plane])padded[i+d]=1;
  const smooth=lowPass(padded,dims);
  for(let i=0;i<field.length;i++)field[i]=Math.max(field[i],smooth[i],boneSupport[i]*.7);
 }
 // Dilation can fill the thin medial thigh gap even before smoothing.
 // Preserve source-empty central columns below the proximal thigh.
 if(midlineX!==undefined){
  const medial=Array.from({length:nx},(_,x)=>x).filter(x=>Math.abs(origin[0]+x*step-midlineX)<.8*step);
  for(let y=1;y<ny-1;y++){
   const t=ramp((-135-origin[1]-y*step)/40);
   if(!t)continue;
   if(medial.some(x=>{for(let z=1;z<nz-1;z++)if(occupied[z*plane+y*nx+x])return true;return false;}))continue;
   for(let z=1;z<nz-1;z++)for(const x of medial)field[z*plane+y*nx+x]*=1-t*t*(3-2*t);
  }
 }
 const outside=new Uint8Array(field.length),queue=new Int32Array(field.length);
 let head=0,tail=1;outside[0]=1;
 while(head<tail){
  const i=queue[head++],x=i%nx,y=Math.floor(i/nx)%ny,z=Math.floor(i/plane);
  // Match the edges used by the tetrahedral subdivision. An air path
  // across a nonexistent diagonal must not retain an internal skin sheet.
  for(const sign of [-1,1])for(let k=1;k<8;k++){
   const a=x+sign*(k&1),b=y+sign*((k>>1)&1),c=z+sign*(k>>2);
   if(a<0||a>=nx||b<0||b>=ny||c<0||c>=nz)continue;
   const j=c*plane+b*nx+a;
   if(!outside[j]&&field[j]<iso){outside[j]=1;queue[tail++]=j;}
  }
 }
 for(let i=0;i<field.length;i++)if(!outside[i]&&field[i]<iso)field[i]=1;
 return interpolateClosedEnvelope(field,dims,origin,step);
}

export function interpolateClosedEnvelope(field:Float32Array,[nx,ny,nz]:Vec3,origin:number[],step:number){
 const plane=nx*ny;
 const points:number[]=[],offsets=corners.map(([x,y,z])=>z*plane+y*nx+x);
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
