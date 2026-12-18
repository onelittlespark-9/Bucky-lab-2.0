export {isRigidLateralSpine} from './rigid-spine-route';
import {DENSITY_AIR_CUTOFF_HU,type AbdomenDensity,type AbdomenPose} from './abdomen-density';
import {nearestSkinInFootprint} from './lateral-detector-contact';
import type {PosedElbow} from './mesh-elbow';
import {detectorHousing,roomSupportStand,roomTabletop,type RoomGeometry} from './room-geometry';

type SupportGeometry=Pick<RoomGeometry,'detectorWidthMm'|'detectorHeightMm'|'beam'>;
const marginMm=1; // numerical separation, not a clinical spacing recommendation
const rowSupport=new WeakMap<AbdomenDensity,Int16Array>();

/** Bound the full trilinear attenuation support in detector depth. An
 * interpolated value above the air cutoff requires at least one above-cutoff
 * neighbour. Expand by one voxel (clipped at the grid boundaries). Yaw never
 * mixes the superior source index into detector depth, so cache X extrema
 * over the source slices for each source Y row. */
export function nearestDensityDepth(pose:AbdomenPose):number{
 const d=pose.density,[nx,ny,nz]=d.dimensions,[sx,sy]=d.spacingMm,[cx,cy]=d.centre;
 let rows=rowSupport.get(d);
 if(!rows){
  rows=new Int16Array(ny*2);
  for(let y=0;y<ny;y++){
   let lo=nx,hi=-1;
   for(let z=0;z<nz;z++){
    const start=(z*ny+y)*nx;
    for(let x=0;x<lo;x++)if(d.hu[start+x]>DENSITY_AIR_CUTOFF_HU){lo=x;break;}
    for(let x=nx-1;x>hi;x--)if(d.hu[start+x]>DENSITY_AIR_CUTOFF_HU){hi=x;break;}
    if(lo===0&&hi===nx-1)break;
   }
   rows[y*2]=lo;rows[y*2+1]=hi;
  }
  rowSupport.set(d,rows);
 }
 const a=-sx*pose.sin,b=sy*pose.cos;
 let near=Infinity;
 for(let y=0;y<ny;y++){
  const lo=rows[y*2],hi=rows[y*2+1];
  if(hi<lo)continue;
  const x=a>=0?Math.max(-.5,lo-1):Math.min(nx-.5,hi+1);
  const yy=b>=0?Math.max(-.5,y-1):Math.min(ny-.5,y+1);
  near=Math.min(near,pose.z+a*(x-cx)+b*(yy-cy));
 }
 return near;
}

/** One rigid move for the actual patient. Never lift an optical copy
 * independently or modify bone/skin, the detector, or the collimation. */
export function supportRigidLateralSpine(pose:PosedElbow,g:SupportGeometry){
 if(!pose.abdomenPose||g.beam!=='vertical')return {pose,correctionMm:0};
 return alignRigidDensity(pose,[detectorHousing(g),roomTabletop(g,!!pose.densityRoomContext)]);
}

/** Upright cervical side-on setup. Keep the registered scan a rigid unit;
 * this corrects depth, not jaw motion, shoulder height or posture. */
export function supportUprightCervicalLateral(pose:PosedElbow,g:SupportGeometry){
 if(g.beam!=='horizontal'||pose.abdomenPose?.density.region!=='Cervical spine')return {pose,correctionMm:0};
 return alignRigidDensity(pose,[detectorHousing(g),roomTabletop(g,!!pose.densityRoomContext),roomSupportStand(g)]);
}

function alignRigidDensity(pose:PosedElbow,blocks:readonly ReturnType<typeof detectorHousing>[]){
 const {abdomenPose}=pose;
 if(!abdomenPose)return {pose,correctionMm:0};
 let correctionMm=Math.max(0,marginMm-nearestDensityDepth(abdomenPose));
 // The interpolated tube-eye contour rides with the pose below. Contact
 // and ray origin still use the established physical support buffers.
 const shell=pose.densityRoomContext??pose.densityRoomSkin;
 if(shell)for(const block of blocks){
  const front=block.centre[2]+block.size[2]/2;
  for(const exterior of new Set([shell,pose.densityRoomSkin??shell])){
   const nearest=nearestSkinInFootprint(exterior,block);
   if(nearest)correctionMm=Math.max(correctionMm,front+marginMm-nearest[2]);
  }
 }
 if(correctionMm===0)return {pose,correctionMm};
 const lift=(p:Float32Array)=>{const q=p.slice();for(let i=2;i<q.length;i+=3)q[i]+=correctionMm;return q;};
 return {correctionMm,pose:{...pose,positions:lift(pose.positions),
  densityRoomSkin:pose.densityRoomSkin&&lift(pose.densityRoomSkin),
  densityPositioningSkin:pose.densityPositioningSkin&&lift(pose.densityPositioningSkin),
  densityRoomContext:pose.densityRoomContext&&lift(pose.densityRoomContext),
  abdomenPose:{...abdomenPose,z:abdomenPose.z+correctionMm}}};
}
