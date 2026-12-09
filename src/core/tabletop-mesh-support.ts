import {nearestSkinInFootprint} from './lateral-detector-contact';
import type {PosedElbow} from './mesh-elbow';
import {detectorHousing,roomTabletop,type RoomGeometry} from './room-geometry';

export type TabletopGeometry=Pick<RoomGeometry,'detectorWidthMm'|'detectorHeightMm'|'beam'>;
// Numerical separation only; this is not a recommended positioning gap.
const clearanceMm=.25;

// Resolve finite contact on the complete geometry before display, targeting
// or attenuation selects individual tissue layers.
export function supportRigidTabletopMesh(pose:PosedElbow,g:TabletopGeometry){
 if(g.beam!=='vertical')return {pose,correctionMm:0};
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
