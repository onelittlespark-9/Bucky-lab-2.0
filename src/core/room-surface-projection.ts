import type {RoomAnatomy} from './room-anatomy';
import type {RoomGeometry} from './room-geometry';
import {patientSurfaceTone} from './patient-surface-tone';
import {roomSurfaceNormals} from './room-surface-normals';
type V=[number,number,number];
// Perspective camera at the actual focal spot; projected positions are in receptor millimetres.
// This is the forward transform of the divergent ray geometry used by projectVolume.
export function receptorPoint(p:V,g:RoomGeometry):[number,number]{
 const sourceY=-g.sourceDistanceMm*Math.tan(g.tubeAngleDeg*Math.PI/180),factor=g.sidMm/Math.max(1,g.sidMm-p[2]);
 return [p[0]*factor,sourceY+(p[1]-sourceY)*factor];
}
export function renderRoomSurface(anatomy:RoomAnatomy,g:RoomGeometry,scale=1,offsetYmm=0,smoothSkin=false,project?:(p:V)=>[number,number],opticalNormals?:Float32Array,samples:1|2=1):{width:number;height:number;data:Uint8ClampedArray;visible:number;depth:Float32Array}{
 // Only the optical preview needs a display grid. Sample the full detector
 // frame at up to 1 px/mm for skin and layers behind it, keeping field
 // coordinates and the separate acquisition grid completely unchanged.
 const sampleMm=smoothSkin||!!anatomy.skin?1:2;
 const width=samples*Math.max(160,Math.min(512,Math.round(g.detectorWidthMm*scale/sampleMm))),height=samples*Math.max(180,Math.min(640,Math.round(g.detectorHeightMm*scale/sampleMm))),n=width*height;
 const data=new Uint8ClampedArray(n*4),depth=new Float32Array(n).fill(-Infinity),p=anatomy.positions,c=anatomy.colours;
 const normals=smoothSkin?(opticalNormals?.length===p.length?opticalNormals:roomSurfaceNormals(p)):null;
 const dot=(nx:number,ny:number,nz:number)=>(-.25*nx+.38*ny+.89*nz)/(Math.hypot(nx,ny,nz)||1);
 const light=(nx:number,ny:number,nz:number)=>.46+.54*Math.abs(dot(nx,ny,nz));
 const W=g.detectorWidthMm*scale,H=g.detectorHeightMm*scale;
 // Only the built-in focal-spot projection supplies a perspective camera.
 // Explicit projection callbacks (e.g. the adapted hip) keep their own depth convention.
 const perspective=!project&&!g.parallel,invDistance=(z:number)=>1/Math.max(1,g.sidMm-z);
 const point=(i:number):V=>{const q:V=[p[i],p[i+1],p[i+2]],r=project?project(q):receptorPoint(q,g);return [(r[0]/W+.5)*width,(.5-(r[1]-offsetYmm)/H)*height,q[2]]};
 for(let i=0;i+8<p.length;i+=9){
  const a=point(i),b=point(i+3),d=point(i+6),det=(b[0]-a[0])*(d[1]-a[1])-(b[1]-a[1])*(d[0]-a[0]);if(Math.abs(det)<1e-6)continue;
  const x0=Math.max(0,Math.floor(Math.min(a[0],b[0],d[0]))),x1=Math.min(width-1,Math.ceil(Math.max(a[0],b[0],d[0]))),y0=Math.max(0,Math.floor(Math.min(a[1],b[1],d[1]))),y1=Math.min(height-1,Math.ceil(Math.max(a[1],b[1],d[1])));
  if(x0>x1||y0>y1)continue;
  const ux=p[i+3]-p[i],uy=p[i+4]-p[i+1],uz=p[i+5]-p[i+2],vx=p[i+6]-p[i],vy=p[i+7]-p[i+1],vz=p[i+8]-p[i+2],nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
  const shade=light(nx,ny,nz),corner=(at:number)=>normals?patientSurfaceTone(dot(normals[at],normals[at+1],normals[at+2])):shade;
  const shadeA=corner(i),shadeB=corner(i+3),shadeC=corner(i+6);
  const ia=perspective?invDistance(a[2]):1,ib=perspective?invDistance(b[2]):1,ic=perspective?invDistance(d[2]):1;
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
   const u=((x+.5-a[0])*(d[1]-a[1])-(y+.5-a[1])*(d[0]-a[0]))/det,v=((b[0]-a[0])*(y+.5-a[1])-(b[1]-a[1])*(x+.5-a[0]))/det;
   if(u<0||v<0||u+v>1)continue;
   // Screen-space barycentrics are linear in reciprocal focal distance, not
   // in physical depth. Recover the triangle/ray intersection before deciding
   // which skin or bone surface is closest to the tube.
   const reciprocal=ia+u*(ib-ia)+v*(ic-ia);
   const z=perspective?g.sidMm-1/reciprocal:a[2]+u*(b[2]-a[2])+v*(d[2]-a[2]),j=y*width+x;
   if(z<=depth[j])continue;depth[j]=z;
   const tone=perspective?(shadeA*ia+u*(shadeB*ib-shadeA*ia)+v*(shadeC*ic-shadeA*ia))/reciprocal:shadeA+u*(shadeB-shadeA)+v*(shadeC-shadeA);
   data[j*4]=c[i]*tone*255;data[j*4+1]=c[i+1]*tone*255;data[j*4+2]=c[i+2]*tone*255;data[j*4+3]=255;
  }
 }
 let visible=0;for(const d of depth)if(Number.isFinite(d))visible++;
 if(anatomy.skin&&anatomy.skin.opacity>0){
 const skin=renderRoomSurface({positions:anatomy.skin.positions,colours:anatomy.skin.colours,kind:'triangles'},g,scale,offsetYmm,true,project,anatomy.skin.opticalNormals,samples),alpha=anatomy.skin.opacity;
 for(let i=0;i<n;i++)if(skin.data[i*4+3]&&skin.depth[i]>=depth[i]){
  const a=data[i*4+3]/255,out=alpha+a*(1-alpha);
  if(!a)visible++;
  for(let j=0;j<3;j++)data[i*4+j]=(skin.data[i*4+j]*alpha+data[i*4+j]*a*(1-alpha))/out;
  data[i*4+3]=Math.round(out*255);
 }
}
 return {width,height,data,visible,depth};
}

// Main tube's-eye positioning only: keep the same camera, CSS frame and
// collimator coordinates. Render the visible patient at a bounded 2× grid
// instead of enlarging the old optical pixels on a high-density display.
export function renderPositioningSurface(anatomy:RoomAnatomy,g:RoomGeometry,scale=1,offsetYmm=0){
 return renderRoomSurface(anatomy,g,scale,offsetYmm,false,undefined,undefined,anatomy.skin&&anatomy.skin.opacity>0?2:1);
}
