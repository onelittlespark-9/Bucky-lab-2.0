import {DETECTOR,detectorLocal,hipPatientPoint,projectHipDetector,turn,dot,type HipGeometry,type HipLandmarks,type HipSetup,type V} from './adapted-hip';
import {renderRoomSurface} from './room-surface-projection';
import {roomSurfaceNormals} from './room-surface-normals';

export const hipOpticalFrame={sidMm:1300,sourceDistanceMm:1300,tubeAngleDeg:0,beam:'horizontal' as const,field:{x:0,y:0,width:0,height:0}};
type Skin={positions:Float32Array;colours:Float32Array;kind:'triangles'};
export type HipOpticalBuffers={positions:Float32Array;normals:Float32Array};

export function hipDetectorSurface(skin:Skin,setup:HipSetup,m:HipLandmarks,g:HipGeometry,buffers?:HipOpticalBuffers){
 const positions=buffers?.positions.length===skin.positions.length?buffers.positions:new Float32Array(skin.positions.length);
 const nativeNormals=roomSurfaceNormals(skin.positions);
 const normals=buffers?.normals.length===nativeNormals.length?buffers.normals:new Float32Array(nativeNormals.length);
 // Express source anatomical directions in the turned trolley and detector
 // basis. Only positions receive offsets. The matte light accepts either sign,
 // so the handedness change between the two detector views does not flip it.
 const basis=(p:V):V=>{
  const q=turn([p[0],p[2],p[1]],setup.yaw);
  return [dot(q,g.horizontal),q[1],dot(q,g.towardSource)];
 };
 const [x,y,z]=[basis([1,0,0]),basis([0,1,0]),basis([0,0,1])];
 for(let i=0;i<positions.length;i+=3){
  positions.set(detectorLocal(hipPatientPoint([skin.positions[i],skin.positions[i+1],skin.positions[i+2]],setup,m),g),i);
  const a=nativeNormals[i],b=nativeNormals[i+1],c=nativeNormals[i+2];
  for(let k=0;k<3;k++)normals[i+k]=a*x[k]+b*y[k]+c*z[k];
 }
 return {positions,normals};
}

export function renderHipDetector(skin:Skin,setup:HipSetup,m:HipLandmarks,g:HipGeometry,buffers?:HipOpticalBuffers){
 const surface=hipDetectorSurface(skin,setup,m,g,buffers);
 return renderRoomSurface({...skin,positions:surface.positions},{...hipOpticalFrame,detectorWidthMm:DETECTOR.width,detectorHeightMm:DETECTOR.height},1,0,true,p=>projectHipDetector(p,g),surface.normals);
}
