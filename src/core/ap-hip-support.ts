import {nearestSkinInFootprint} from './lateral-detector-contact';
import type {PosedElbow} from './mesh-elbow';
import {detectorHousing,roomTabletop,type RoomGeometry} from './room-geometry';

type Geometry=Pick<RoomGeometry,'detectorWidthMm'|'detectorHeightMm'|'beam'>;
// Numerical separation only; this is not a recommended positioning gap.
const clearanceMm=.25;

/** Resolve contact against the two finite support surfaces shown in the AP
 * hip room. Internal tissues, exterior and detector projection must all
 * receive the same rigid translation. */
export function supportApHip(pose:PosedElbow,positionId:string,g:Geometry){
 if(positionId!=='hip-ap'||pose.radiographRegion!=='Hip'||g.beam!=='vertical')return {pose,correctionMm:0};
 let correctionMm=0;
 for(const support of [detectorHousing(g),roomTabletop(g,false)]){
  const nearest=nearestSkinInFootprint(pose.positions,support);
  if(nearest)correctionMm=Math.max(correctionMm,support.centre[2]+support.size[2]/2+clearanceMm-nearest[2]);
 }
 if(correctionMm===0)return {pose,correctionMm};
 const positions=pose.positions.slice();
 for(let i=2;i<positions.length;i+=3)positions[i]+=correctionMm;
 return {pose:{...pose,positions},correctionMm};
}
