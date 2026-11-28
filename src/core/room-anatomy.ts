import type {TeachingVolume} from './teaching-volume';
import type {ProjectionOptions} from './drr';
import {detectorGeometry} from './drr';
import {elbowPhysicalPoint,type ElbowModel,type ElbowSettings} from './mesh-elbow';
export type RoomAnatomy={positions:Float32Array;colours:Float32Array;kind:'points'|'triangles'};
// The room coordinate frame is in millimetres: receptor x right, y up, z towards source.
export function volumeRoomAnatomy(v:TeachingVolume,o:ProjectionOptions):RoomAnatomy{
 const [nx,ny,nz]=v.source.manifest.dimensions,[sx,sy,sz]=v.source.manifest.spacingMm,b=v.source.manifest.coverage?.sourceBounds;
 const target=o.sourceCentreVoxel??[(nx-1)/2+(b?.x0??0),(ny-1)/2+(b?.y0??0),(nz-1)/2+(b?.z0??0)];
 const cx=target[0]-(b?.x0??0),cy=target[1]-(b?.y0??0),cz=target[2]-(b?.z0??0);
 const lateral=o.view==='LATERAL',pa=o.view==='PA',d=detectorGeometry(v,o).depthMm/2;
 const angle=(o.rotationDeg??0)*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
 const shiftX=(o.patientXPercent??0)/100*(o.detectorWidthCm??35)*10,shiftY=-(o.patientYPercent??0)/100*(o.detectorHeightCm??43)*10;
 const step=Math.max(1,Math.ceil(Math.max(nx,ny,nz)/105)),positions:number[]=[],colours:number[]=[];
 const occupied=(x:number,y:number,z:number)=>x>=0&&x<nx&&y>=0&&y<ny&&z>=0&&z<nz&&v.huAt(x,y,z)>-350;
 for(let z=0;z<nz;z+=step)for(let y=0;y<ny;y+=step)for(let x=0;x<nx;x+=step){
  if(!occupied(x,y,z))continue;
  if(occupied(x-step,y,z)&&occupied(x+step,y,z)&&occupied(x,y-step,z)&&occupied(x,y+step,z)&&occupied(x,y,z-step)&&occupied(x,y,z+step))continue;
  const a=(x-cx)*sx,b=(y-cy)*sy,rx=c*a-s*b,ry=s*a+c*b;
  positions.push((lateral?ry:rx)+shiftX,(z-cz)*sz+shiftY,d+(lateral?-rx:pa?ry:-ry));
  const hu=v.huAt(x,y,z),shade=hu>250?.86:1;colours.push(.82*shade,.62*shade,.49*shade);
 }
 return {positions:new Float32Array(positions),colours:new Float32Array(colours),kind:'points'};
}
export function elbowRoomAnatomy(model:ElbowModel,s:ElbowSettings):RoomAnatomy{
 const tris=model.triangles.filter(t=>!t.tissue||s.showMuscles!==false);
 const positions=new Float32Array(tris.length*9),colours=new Float32Array(positions.length);
 let i=0;for(const t of tris)for(const p of t.points){positions.set(elbowPhysicalPoint(model,s,p,t.bone,t.tissue==='muscle'),i);colours.set(t.tissue==='muscle'?[.66,.27,.23]:[.92,.83,.66],i);i+=3}
 return {positions,colours,kind:'triangles'};
}
