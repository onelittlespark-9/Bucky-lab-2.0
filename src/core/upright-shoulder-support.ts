import {nearestSkinInFootprint} from './lateral-detector-contact';
import type {PosedElbow} from './mesh-elbow';
import {detectorHousing,type RoomGeometry} from './room-geometry';

type Geometry=Pick<RoomGeometry,'beam'|'detectorWidthMm'|'detectorHeightMm'>;

// Numerical equipment clearance, not clinical shoulder positioning.
const marginMm=.25;

/** Shift the complete registered pose and its teaching landmark as one
 * unit, only when it penetrates the finite upright housing footprint. */
export function supportUprightShoulder(pose:PosedElbow,geometry:Geometry){
 if(geometry.beam!=='horizontal'||pose.radiographRegion!=='Shoulder')return {pose,correctionMm:0};
 const housing=detectorHousing(geometry),nearest=nearestSkinInFootprint(pose.positions,housing);
 const correctionMm=nearest?Math.max(0,housing.centre[2]+housing.size[2]/2+marginMm-nearest[2]):0;
 if(correctionMm===0)return {pose,correctionMm};
 const positions=pose.positions.slice();
 for(let i=2;i<positions.length;i+=3)positions[i]+=correctionMm;
 const joint=pose.shoulderJoint;
 const shoulderJoint:PosedElbow['shoulderJoint']=joint?[joint[0],joint[1],joint[2]+correctionMm]:undefined;
 return {pose:{...pose,positions,shoulderJoint},correctionMm};
}
