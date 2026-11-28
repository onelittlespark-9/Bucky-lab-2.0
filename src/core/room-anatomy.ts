import type {TeachingVolume} from './teaching-volume';
import type {ProjectionOptions} from './drr';
import {detectorGeometry,sourceSide} from './drr';
import {poseElbow,type ElbowModel,type ElbowSettings,type PosedElbow} from './mesh-elbow';
export type RoomAnatomy={positions:Float32Array;colours:Float32Array;kind:'points'|'triangles'};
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
// Build a closed exterior surface from the same HU samples that generate exposure.
// Coarse sampling only affects the room mesh, not the full resolution ray integral.
export function volumeRoomAnatomy(v:TeachingVolume,o:ProjectionOptions):RoomAnatomy{
 const [nx,ny,nz]=v.source.manifest.dimensions;
 const step=Math.max(1,Math.ceil(Math.max(nx,ny,nz)/70));
 const a=Math.ceil(nx/step),b=Math.ceil(ny/step),c=Math.ceil(nz/step),n=a*b*c;
 const occupied=new Uint8Array(n),outside=new Uint8Array(n),queue=new Int32Array(n);
 const index=(x:number,y:number,z:number)=>(z*b+y)*a+x;
 const valid=(x:number,y:number,z:number)=>x>=0&&x<a&&y>=0&&y<b&&z>=0&&z<c;
 for(let z=0;z<c;z++)for(let y=0;y<b;y++)for(let x=0;x<a;x++)occupied[index(x,y,z)]=v.huAt(x*step,y*step,z*step)>-350?1:0;
 let head=0,tail=0;
 const enqueue=(x:number,y:number,z:number)=>{if(!valid(x,y,z))return;const i=index(x,y,z);if(!occupied[i]&&!outside[i]){outside[i]=1;queue[tail++]=i}};
 for(let z=0;z<c;z++)for(let y=0;y<b;y++){enqueue(0,y,z);enqueue(a-1,y,z)}
 for(let z=0;z<c;z++)for(let x=0;x<a;x++){enqueue(x,0,z);enqueue(x,b-1,z)}
 for(let y=0;y<b;y++)for(let x=0;x<a;x++){enqueue(x,y,0);enqueue(x,y,c-1)}
 const dirs:Vec[]=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
 while(head<tail){const i=queue[head++],x=i%a,y=Math.floor(i/a)%b,z=Math.floor(i/(a*b));for(const [dx,dy,dz] of dirs)enqueue(x+dx,y+dy,z+dz);}
 const positions:number[]=[],colours:number[]=[],map=volumeRoomTransform(v,o);
 const corners:Vec[][]=[
 [[1,-1,-1],[1,1,-1],[1,1,1],[1,-1,1]],
 [[-1,-1,1],[-1,1,1],[-1,1,-1],[-1,-1,-1]],
 [[-1,1,-1],[-1,1,1],[1,1,1],[1,1,-1]],
 [[-1,-1,1],[-1,-1,-1],[1,-1,-1],[1,-1,1]],
 [[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]],
 [[1,-1,-1],[-1,-1,-1],[-1,1,-1],[1,1,-1]]
 ];
 for(let z=0;z<c;z++)for(let y=0;y<b;y++)for(let x=0;x<a;x++){
  if(!occupied[index(x,y,z)])continue;
  for(let d=0;d<6;d++){
   const [dx,dy,dz]=dirs[d],xx=x+dx,yy=y+dy,zz=z+dz;
   if(valid(xx,yy,zz)&&!outside[index(xx,yy,zz)])continue;
   for(const j of [0,1,2,0,2,3]){
    const p=corners[d][j];positions.push(...map(Math.max(-.5,Math.min(nx-.5,(x+p[0]/2)*step)),Math.max(-.5,Math.min(ny-.5,(y+p[1]/2)*step)),Math.max(-.5,Math.min(nz-.5,(z+p[2]/2)*step))));
    colours.push(.85,.67,.54);
   }
  }
 }
 return {positions:new Float32Array(positions),colours:new Float32Array(colours),kind:'triangles'};
}
export function elbowRoomAnatomy(model:ElbowModel,s:ElbowSettings,posed:PosedElbow=poseElbow(model,s)):RoomAnatomy{
 return {positions:posed.positions,colours:posed.colours,kind:'triangles'};
}
