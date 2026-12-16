import {DETECTOR,detectorLocal,hipPatientPoint,type HipGeometry,type HipLandmarks,type HipSetup,type V} from './adapted-hip';

type Pixel=[number,number];
function clipDepth(poly:V[],plane:number,sign:number){
 const clipped:V[]=[];
 for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length],da=(a[2]-plane)*sign,db=(b[2]-plane)*sign;
  if(da>=0)clipped.push(a);
  if((da<0&&db>0)||(da>0&&db<0)){
   const t=da/(da-db);
   clipped.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),plane]);
  }
 }
 return clipped;
}

/** Geometric intersection silhouette of only the registered opposite
 * femur. Clip to the finite source-to-receptor slab before projection.
 * A hit is neither an attenuation estimate nor a clinical obstruction. */
export function hipOppositeFemurCoverage(setup:HipSetup,g:HipGeometry,m:HipLandmarks,opposite:Float32Array){
 const {width,height}=DETECTOR;
 if(!g.impact||g.sid<=0)return null;
 const hit=detectorLocal(g.impact,g);
 if(Math.abs(hit[0])>width/2||Math.abs(hit[1])>height/2)return null;
 const [sx,sy,sd]=detectorLocal(g.source,g),nearSource=sd-1e-6;
 if(nearSource<=0)return null;
 const mask=new Uint8Array(width*height);
 const point=(i:number)=>detectorLocal(hipPatientPoint([opposite[i],opposite[i+1],opposite[i+2]],setup,m),g);
 const pixel=([x,y,z]:V):Pixel=>{
  const scale=sd/(sd-z);
  return [width/2+sx+(x-sx)*scale,height/2-sy-(y-sy)*scale];
 };
 const paint=([ax,ay]:Pixel,[bx,by]:Pixel,[cx,cy]:Pixel)=>{
  const ux=bx-ax,uy=by-ay,vx=cx-ax,vy=cy-ay,det=ux*vy-uy*vx;
  if(Math.abs(det)<1e-12)return;
  const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy)-.5)),y1=Math.min(height-1,Math.floor(Math.max(ay,by,cy)-.5));
  const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx)-.5)),x1=Math.min(width-1,Math.floor(Math.max(ax,bx,cx)-.5));
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
   const i=y*width+x;if(mask[i])continue;
   const dx=x+.5-ax,dy=y+.5-ay,a=(dx*vy-dy*vx)/det,b=(ux*dy-uy*dx)/det;
   if(a>=-1e-10&&b>=-1e-10&&a+b<=1+1e-10)mask[i]=1;
  }
 };
 for(let i=0;i+8<opposite.length;i+=9){
  const vertices=[point(i),point(i+3),point(i+6)];
  const clipped=clipDepth(clipDepth(vertices,0,1),nearSource,-1);
  if(clipped.length<3)continue;
  const [first,...rest]=clipped.map(pixel);
  for(let j=0;j<rest.length-1;j++)paint(first,rest[j],rest[j+1]);
 }
 let covered=0,path='';
 for(let y=0;y<height;y++)for(let x=0;x<width;){
  if(!mask[y*width+x]){x++;continue;}
  const first=x;
  while(x<width&&mask[y*width+x])x++;
  const span=x-first;covered+=span;
  path+='M'+(first-width/2)+' '+(y-height/2)+'h'+span+'v1h-'+span+'Z';
 }
 return {mask,path,covered,total:width*height};
}
