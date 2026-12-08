import type {RegionalMesh} from './regional-mesh';
export const ADAPTED_HIP_ID='hip-horizontal-beam-setup';
export const ADAPTED_HIP_TITLE='Horizontal-beam lateral hip';
export type V=[number,number,number];
export type Side='Left'|'Right';
export type HipSetup={x:number;z:number;height:number;yaw:number;receiverX:number;receiverY:number;receiverZ:number;receiverYaw:number;tubeY:number;tubeZ:number;tubeYaw:number};
export type HipLandmarks={posterior:number;midline:number;head:V;neck:V};
export const DETECTOR={width:300,height:240};
const rad=Math.PI/180, TUBE_X=535;
const add=(a:V,b:V):V=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub=(a:V,b:V):V=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const mul=(a:V,b:number):V=>[a[0]*b,a[1]*b,a[2]*b];
export const dot=(a:V,b:V)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const angle=(n:number)=>Math.acos(Math.min(1,Math.max(-1,n)))/rad;

/** Estimate teaching landmarks on the native registered proximal femur.
 * The two sampled surface groups are not manually segmented clinical labels. */
export function hipLandmarks(mesh:RegionalMesh,side:Side):HipLandmarks{
 const midline=mesh.registration?.hipMidlineX,index=mesh.registration?.bones.indexOf('ta2-1360.'+(side==='Left'?'l':'r'))??-1;
 const shell=mesh.registration?.materials?.indexOf('envelope')??-1,sign=side==='Left'?1:-1;
 if(midline===undefined||!Number.isFinite(midline)||index<0||shell<0)throw Error('Hip setup requires a registered bilateral atlas');
 const samples=[new Map<string,V>(),new Map<string,V>()];let posterior=Infinity;
 for(let i=0;i<mesh.layers.length;i++){
  const layer=mesh.layers[i];if(layer!==index&&layer!==shell)continue;
  for(let k=i*9;k<i*9+9;k+=3){
   const x=mesh.positions[k]-midline,y=mesh.positions[k+1],z=mesh.positions[k+2];
   if(layer===shell){posterior=Math.min(posterior,z);continue;}
   const d=x*sign;
   const j=y> -71&&d>=58&&d<76?0:y>= -100&&y< -65&&d>=95&&d<112?1:-1;
   if(j>=0){const p:V=[x,z,y];samples[j].set(p.join(','),p);}
  }
 }
 const [head,base]=samples.map(m=>{
  if(m.size<30)throw Error('Proximal hip landmarks are not available');
  const sum=[0,0,0] as V;for(const p of m.values())for(let i=0;i<3;i++)sum[i]+=p[i];
  return mul(sum,1/m.size);
 });
 if(!Number.isFinite(posterior)||Math.hypot(...sub(base,head))<12)throw Error('Invalid hip landmarks');
 return {posterior,midline,head,neck:sub(base,head)};
}
export function turn(p:V,yaw:number):V{
 const c=Math.cos(yaw*rad),s=Math.sin(yaw*rad);
 return [c*p[0]+s*p[2],p[1],-s*p[0]+c*p[2]];
}
export const trolleyPoint=(p:V,g:HipSetup):V=>add(turn(p,g.yaw),[g.x,g.height,g.z]);
export function hipPatientPoint(atlas:V,g:HipSetup,m:HipLandmarks):V{
 return trolleyPoint([atlas[0]-m.midline,atlas[2]-m.posterior,atlas[1]],g);
}
export function setupGeometry(g:HipSetup,side:Side,m:HipLandmarks){
 const sign=side==='Left'?1:-1,r=g.receiverYaw*rad,t=g.tubeYaw*rad;
 const centre:V=[sign*g.receiverX,g.receiverY,g.receiverZ],source:V=[-sign*TUBE_X,g.tubeY,g.tubeZ];
 const towardSource:V=[-sign*Math.cos(r),0,Math.sin(r)],horizontal:V=[sign*Math.sin(r),0,Math.cos(r)];
 const ray:V=[sign*Math.cos(t),0,-Math.sin(t)],target=trolleyPoint([m.head[0],m.head[1]-m.posterior,m.head[2]],g);
 const sourceLocal=sub(source,centre),sid=dot(sourceLocal,towardSource);
 const denom=dot(ray,towardSource),along=-sid/denom;
 const impact=sid>0&&denom<-.001?add(source,mul(ray,along)):null;
 const toTarget=sub(target,source),targetDistance=dot(toTarget,ray),perp=sub(toTarget,mul(ray,targetDistance));
 const neck=turn(m.neck,g.yaw);
 const neckError=90-angle(Math.abs(dot(neck,towardSource))/Math.hypot(...neck));
 return {centre,source,towardSource,horizontal,sid,ray,target,impact,neck,
  targetError:targetDistance>0?Math.hypot(...perp):Infinity,
  detectorError:impact?Math.hypot(...sub(impact,centre)):Infinity,
  incidence:angle(-denom),neckError};
}
export type HipGeometry=ReturnType<typeof setupGeometry>;
export function detectorLocal(p:V,g:HipGeometry):V{
 const q=sub(p,g.centre);
 return [dot(q,g.horizontal),q[1],dot(q,g.towardSource)];
}
export function projectHipDetector(local:V,g:HipGeometry):[number,number]{
 const [x,y,z]=detectorLocal(g.source,g),factor=z/Math.max(1,z-local[2]);
 return [x+(local[0]-x)*factor,y+(local[1]-y)*factor];
}
export const neutralTrolley={x:0,z:0,height:760,yaw:0};
export function referenceHipSetup(side:Side,m:HipLandmarks):HipSetup{
 // A simulator demonstration formed from the registered model, not fixed
 // clinical coordinates. The unaffected leg is not articulated.
 const sign=side==='Left'?1:-1;
 let yaw=Math.atan2(sign*m.neck[0],m.neck[2])/rad;
 if(yaw>90)yaw-=180;if(yaw< -90)yaw+=180;
 const zAt=(x:number)=>m.head[2]-Math.tan(yaw*rad)*(x*sign-m.head[0]*sign);
 const height=neutralTrolley.height+m.head[1]-m.posterior;
 if(Math.abs(yaw)>57||Math.abs(zAt(-sign*TUBE_X))>900||Math.abs(zAt(sign*280))>900)throw Error('Hip reference setup is outside this exercise’s teaching room');
 return {...neutralTrolley,receiverX:280,receiverY:height,receiverZ:zAt(sign*280),receiverYaw:yaw,tubeYaw:yaw,tubeY:height,tubeZ:zAt(-sign*TUBE_X)};
}
export function initialHipSetup(side:Side,m:HipLandmarks):HipSetup{
 const g=referenceHipSetup(side,m);
 return {...g,x:44,z:46,yaw:12,receiverY:g.receiverY+24,receiverYaw:g.receiverYaw+15,tubeYaw:g.tubeYaw-8};
}

/** Simplified, solid teaching deck, also drawn to this footprint in plan.
 * No support frame or unmodelled leg is implicitly considered clear. */
export const TROLLEY_DECK={min:[-275,-50,-743] as V,max:[275,0,547] as V};

export function oppositeHipFemur(mesh:RegionalMesh,side:Side){
 const index=mesh.registration?.bones.indexOf('ta2-1360.'+(side==='Left'?'r':'l'))??-1;
 if(index<0)throw Error('Opposite femur is missing from the registered hip atlas');
 let count=0;
 for(const layer of mesh.layers)if(layer===index)count++;
 if(!count)throw Error('Opposite femur has no triangles');
 const positions=new Float32Array(count*9);
 let offset=0;
 for(let i=0;i<mesh.layers.length;i++)if(mesh.layers[i]===index){
  positions.set(mesh.positions.subarray(i*9,i*9+9),offset);offset+=9;
 }
 return positions;
}

function firstBoxHit(origin:V,direction:V,limit:number,min:V,max:V){
 let lo=0,hi=limit;
 for(let k=0;k<3;k++){
  if(Math.abs(direction[k])<1e-10){if(origin[k]<min[k]||origin[k]>max[k])return null;continue;}
  const a=(min[k]-origin[k])/direction[k],b=(max[k]-origin[k])/direction[k];
  lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));
  if(lo>hi)return null;
 }
 return lo;
}

// Exact two-sided intersection with the native triangles; measure the first
// crossing, not path length (which would require a watertight source).
function firstTriangleHit(p:Float32Array,o:V,d:V,limit:number){
 let first:number|null=null;
 for(let i=0;i<p.length;i+=9){
  const ax=p[i],ay=p[i+1],az=p[i+2];
  const ux=p[i+3]-ax,uy=p[i+4]-ay,uz=p[i+5]-az;
  const vx=p[i+6]-ax,vy=p[i+7]-ay,vz=p[i+8]-az;
  const px=d[1]*vz-d[2]*vy,py=d[2]*vx-d[0]*vz,pz=d[0]*vy-d[1]*vx;
  const det=ux*px+uy*py+uz*pz;
  if(Math.abs(det)<1e-10)continue;
  const tx=o[0]-ax,ty=o[1]-ay,tz=o[2]-az;
  const u=(tx*px+ty*py+tz*pz)/det;
  if(u < -1e-8||u>1+1e-8)continue;
  const qx=ty*uz-tz*uy,qy=tz*ux-tx*uz,qz=tx*uy-ty*ux;
  const v=(d[0]*qx+d[1]*qy+d[2]*qz)/det;
  if(v < -1e-8||u+v>1+1e-8)continue;
  const t=(vx*qx+vy*qy+vz*qz)/det;
  if(t>=0&&t<=limit&&(first===null||t<first))first=t;
 }
 return first;
}

export function hipBeamPath(setup:HipSetup,g:HipGeometry,m:HipLandmarks,opposite:Float32Array){
 if(!g.impact)return null;
 const hit=detectorLocal(g.impact,g);
 if(Math.abs(hit[0])>DETECTOR.width/2||Math.abs(hit[1])>DETECTOR.height/2)return null;
 const limit=dot(sub(g.impact,g.source),g.ray);
 if(limit<=0)return null;
 // Invert precisely the transforms used by the visible patient and deck.
 const o=turn(sub(g.source,[setup.x,setup.height,setup.z]),-setup.yaw);
 const d=turn(g.ray,-setup.yaw);
 const deck=firstBoxHit(o,d,limit,TROLLEY_DECK.min,TROLLEY_DECK.max);
 const oppositeFemur=firstTriangleHit(opposite,[o[0]+m.midline,o[2],o[1]+m.posterior],[d[0],d[2],d[1]],limit);
 const point=(t:number|null)=>t===null?null:add(g.source,mul(g.ray,t));
 return {deck:point(deck),oppositeFemur:point(oppositeFemur)};
}
export type HipBeamPath=ReturnType<typeof hipBeamPath>;

/** Model the deck only, along the finite sightline from the focal spot to
 * each 1 mm receptor cell centre. This is not a collimated exposure. */
export function hipDeckCoverage(setup:HipSetup,g:HipGeometry){
 if(!g.impact||g.sid<=0)return null;
 const hit=detectorLocal(g.impact,g),{width,height}=DETECTOR;
 if(Math.abs(hit[0])>width/2||Math.abs(hit[1])>height/2)return null;
 const o=turn(sub(g.source,[setup.x,setup.height,setup.z]),-setup.yaw);
 const centre=turn(sub(g.centre,g.source),-setup.yaw),across=turn(g.horizontal,-setup.yaw);
 const d:V=[0,0,0],mask=new Uint8Array(width*height);
 let blocked=0,path='';
 for(let row=0;row<height;row++){
  d[1]=centre[1]+height/2-row-.5;
  let from=-1,last=-1;
  for(let col=0;col<width;col++){
   const offset=col+.5-width/2;
   d[0]=centre[0]+offset*across[0];d[2]=centre[2]+offset*across[2];
   if(firstBoxHit(o,d,1,TROLLEY_DECK.min,TROLLEY_DECK.max)===null)continue;
   mask[row*width+col]=1;blocked++;
   if(from<0)from=col;last=col;
  }
  // A finite rectangular deck projects to a convex silhouette on the
  // near receptor. Contiguous runs also keep the SVG small on phones.
  if(from>=0){
   const len=last-from+1;
   path+='M'+(from-width/2)+' '+(row-height/2)+'h'+len+'v1h-'+len+'Z';
  }
 }
 return {blocked,total:width*height,mask,path};
}
