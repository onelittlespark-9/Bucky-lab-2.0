import type {TeachingVolume} from './teaching-volume';
import type {ProjectionOptions} from './drr';
import {detectorGeometry,sourceSide} from './drr';
import {poseElbow,type ElbowModel,type ElbowSettings,type PosedElbow} from './mesh-elbow';
// Optical normals apply only to a matching posed skin triangle buffer.
export type RoomAnatomy={positions:Float32Array;colours:Float32Array;kind:'points'|'triangles';skin?:{positions:Float32Array;colours:Float32Array;opacity:number;opticalNormals?:Float32Array}};
type Vec=[number,number,number];
// Receptor coordinates in mm: x right, y up, z towards the focal spot.
export function volumeRoomTransform(v:TeachingVolume,o:ProjectionOptions){
 const [nx,ny,nz]=v.source.manifest.dimensions,[sx,sy,sz]=v.source.manifest.spacingMm,b=v.source.manifest.coverage?.sourceBounds;
 const target=o.sourceCentreVoxel??[(nx-1)/2+(b?.x0??0),(ny-1)/2+(b?.y0??0),(nz-1)/2+(b?.z0??0)];
 const cx=target[0]-(b?.x0??0),cy=target[1]-(b?.y0??0),cz=target[2]-(b?.z0??0);
 const lateral=o.view==='LATERAL',sdir=sourceSide(v,o.view??'AP'),d=detectorGeometry(v,o).depthMm/2;
 const angle=(o.rotationDeg??0)*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
 const shiftX=(o.patientXPercent??0)/100*(o.detectorWidthCm??35)*10,shiftY=-(o.patientYPercent??0)/100*(o.detectorHeightCm??43)*10;
 return (x:number,y:number,z:number):Vec=>{
  const a=(x-cx)*sx,b=(y-cy)*sy,rx=c*a-s*b,ry=s*a+c*b;
  return [(lateral?ry:rx)+shiftX,(z-cz)*sz+shiftY,d+(lateral?-rx:sdir*ry)];
 };
}
// Reconstruct a continuous exterior from the same positioned HU volume, with local
// morphology to suppress holes and detached table/scan fragments. This is a
// rendering surface only: original HU samples are untouched by these operations.
const localSurfaces=new WeakMap<TeachingVolume,Float32Array>();
const dirs:Vec[]=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
function localExterior(v:TeachingVolume):Float32Array{
 const cached=localSurfaces.get(v);if(cached)return cached;
 const [nx,ny,nz]=v.source.manifest.dimensions,step=Math.max(1,Math.ceil(Math.max(nx,ny,nz)/120));
 const a=Math.ceil(nx/step)+2,b=Math.ceil(ny/step)+2,c=Math.ceil(nz/step)+2,n=a*b*c,plane=a*b;
 const at=(x:number,y:number,z:number)=>(z*b+y)*a+x,valid=(x:number,y:number,z:number)=>x>=0&&x<a&&y>=0&&y<b&&z>=0&&z<c;
 let mask:Uint8Array=new Uint8Array(n);
 for(let z=1;z<c-1;z++)for(let y=1;y<b-1;y++)for(let x=1;x<a-1;x++){
  const xx=Math.min(nx-1,(x-1)*step),yy=Math.min(ny-1,(y-1)*step),zz=Math.min(nz-1,(z-1)*step);
  mask[at(x,y,z)]=v.huAt(xx,yy,zz)>-500?1:0;
 }
 // Separable binary closing bridges small acquisition streaks without altering HU.
 function morph(input:Uint8Array,dilate:boolean){let cur=input;
  for(const delta of [1,a,plane]){const next=new Uint8Array(n);for(let z=1;z<c-1;z++)for(let y=1;y<b-1;y++)for(let x=1;x<a-1;x++){const i=at(x,y,z);next[i]=dilate?Math.max(cur[i],cur[i-delta],cur[i+delta]):Math.min(cur[i],cur[i-delta],cur[i+delta]);}cur=next;}return cur;
 }
 mask=morph(morph(mask,true),true);mask=morph(morph(mask,false),false);
 // Reject isolated low-volume components, retaining substantial arms/limbs.
 const labels=new Int32Array(n),queue=new Int32Array(n),sizes=[0];let label=0;
 for(let i=0;i<n;i++){if(!mask[i]||labels[i])continue;label++;let head=0,tail=0;queue[tail++]=i;labels[i]=label;
  while(head<tail){const j=queue[head++],x=j%a,y=Math.floor(j/a)%b,z=Math.floor(j/plane);for(const [dx,dy,dz] of dirs){const X=x+dx,Y=y+dy,Z=z+dz;if(!valid(X,Y,Z))continue;const k=at(X,Y,Z);if(mask[k]&&!labels[k]){labels[k]=label;queue[tail++]=k;}}}sizes.push(tail);
 }
 const biggest=Math.max(0,...sizes),minimum=Math.max(4,biggest*.025);
 for(let i=0;i<n;i++)if(mask[i]&&sizes[labels[i]]<minimum)mask[i]=0;
 // Fill only cavities enclosed by the exterior (lungs and internal air remain in the actual HU volume).
 const outside=new Uint8Array(n);let head=0,tail=0;queue[tail++]=0;outside[0]=1;
 while(head<tail){const i=queue[head++],x=i%a,y=Math.floor(i/a)%b,z=Math.floor(i/plane);for(const [dx,dy,dz] of dirs){const X=x+dx,Y=y+dy,Z=z+dz;if(!valid(X,Y,Z))continue;const j=at(X,Y,Z);if(!outside[j]&&!mask[j]){outside[j]=1;queue[tail++]=j;}}}
 let field=Float32Array.from(outside,v=>1-v);
 // Smooth the signed occupancy before extracting the isosurface, not afterwards.
 for(let pass=0;pass<2;pass++)for(const delta of [1,a,plane]){const next=new Float32Array(n);for(let z=1;z<c-1;z++)for(let y=1;y<b-1;y++)for(let x=1;x<a-1;x++){const i=at(x,y,z);next[i]=(field[i-delta]+2*field[i]+field[i+delta])*.25;}field=next;}
 const offsets:Vec[]=[[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]],tetra=[[0,1,2,6],[0,2,3,6],[0,3,7,6],[0,7,4,6],[0,4,5,6],[0,5,1,6]],positions:number[]=[];
 for(let z=0;z<c-1;z++)for(let y=0;y<b-1;y++)for(let x=0;x<a-1;x++){
  const values=offsets.map(([dx,dy,dz])=>field[at(x+dx,y+dy,z+dz)]);
  if(values.every(v=>v>=.5)||values.every(v=>v<.5))continue;
  const edge=(i:number,j:number):Vec=>{const t=(.5-values[i])/(values[j]-values[i]),p=offsets[i],q=offsets[j];return [(x+p[0]+(q[0]-p[0])*t-1)*step,(y+p[1]+(q[1]-p[1])*t-1)*step,(z+p[2]+(q[2]-p[2])*t-1)*step]};
  const emit=(p:Vec,q:Vec,r:Vec)=>positions.push(...p,...q,...r);
  for(const t of tetra){const inside=t.filter(i=>values[i]>=.5),out=t.filter(i=>values[i]<.5);if(inside.length===1){emit(edge(inside[0],out[0]),edge(inside[0],out[1]),edge(inside[0],out[2]));}else if(inside.length===3){emit(edge(out[0],inside[0]),edge(out[0],inside[2]),edge(out[0],inside[1]));}else if(inside.length===2){const p=edge(inside[0],out[0]),q=edge(inside[0],out[1]),r=edge(inside[1],out[0]),s=edge(inside[1],out[1]);emit(p,q,r);emit(q,s,r);}}
 }
 const mesh=new Float32Array(positions);localSurfaces.set(v,mesh);return mesh;
}
export function volumeRoomAnatomy(v:TeachingVolume,o:ProjectionOptions):RoomAnatomy{
 const local=localExterior(v),map=volumeRoomTransform(v,o),positions=new Float32Array(local.length),colours=new Float32Array(local.length);
 for(let i=0;i<local.length;i+=3){positions.set(map(local[i],local[i+1],local[i+2]),i);colours.set([.85,.67,.54],i);}
 return {positions,colours,kind:'triangles'};
}
export function elbowRoomAnatomy(model:ElbowModel,s:ElbowSettings,posed:PosedElbow=poseElbow(model,s)):RoomAnatomy{
 return {positions:posed.positions,colours:posed.colours,kind:'triangles'};
}
