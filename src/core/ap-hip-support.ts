import type {PosedElbow} from './mesh-elbow';
import {supportRigidTabletopMesh,type TabletopGeometry} from './tabletop-mesh-support';

/** Resolve contact only for the rigid AP hip source, not adapted hip. */
export function supportApHip(pose:PosedElbow,positionId:string,g:TabletopGeometry){
 return positionId==='hip-ap'&&pose.radiographRegion==='Hip'
  ?supportRigidTabletopMesh(pose,g):{pose,correctionMm:0};
}
