import {nearestSkinInFootprint} from './lateral-detector-contact';
import type {PosedElbow} from './mesh-elbow';
import {detectorHousing,type RoomGeometry} from './room-geometry';

type Geometry=Pick<RoomGeometry,'detectorWidthMm'|'detectorHeightMm'|'beam'>;
export const FRONTAL_HOUSING_MARGIN_MM=.25; // Numerical clearance, not a clinical spacing.

export function supportRegisteredFrontalChest(pose:PosedElbow,geometry:Geometry,projection:string,sourceKind?:string){
 const unchanged={pose,correctionMm:0};
 if(geometry.beam!=='horizontal'||sourceKind!=='radregistry-credited-candidate'||!/^(AP|PA)\b/i.test(projection)||
  pose.abdomenPose||pose.densityRoomSkin||pose.densityRoomContext)return unchanged;
 const housing=detectorHousing(geometry);
 const nearest=nearestSkinInFootprint(pose.positions,housing);
 if(!nearest)return unchanged;
 const correctionMm=Math.max(0,housing.centre[2]+housing.size[2]/2+FRONTAL_HOUSING_MARGIN_MM-nearest[2]);
 if(correctionMm<1e-5)return unchanged;
 // Preserve yaw, centring and shape; room, teaching and acquisition get this
 // same resolved buffer, including all registered internal structures.
 const positions=pose.positions.slice();
 for(let i=2;i<positions.length;i+=3)positions[i]+=correctionMm;
 return {pose:{...pose,positions},correctionMm};
}
