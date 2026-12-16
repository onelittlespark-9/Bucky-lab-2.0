import type {PosedElbow} from './mesh-elbow';
import {supportRigidTabletopMesh,type TabletopGeometry} from './tabletop-mesh-support';

/** Use the registered hand as one rigid model; never lift only the skin. */
export function supportHandAtTabletop(pose:PosedElbow,positionId:string,g:TabletopGeometry){
 return pose.radiographRegion==='Hand'&&(positionId==='hand-pa'||positionId==='hand-oblique')
  ?supportRigidTabletopMesh(pose,g):{pose,correctionMm:0};
}
