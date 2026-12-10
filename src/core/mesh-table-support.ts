import {nearestSkinInFootprint} from './lateral-detector-contact';
import type {PosedElbow} from './mesh-elbow';
import {detectorHousing,roomTabletop,type RoomGeometry} from './room-geometry';

type Geometry = Pick<RoomGeometry,'detectorWidthMm'|'detectorHeightMm'|'beam'>;
export const MESH_TABLE_MARGIN_MM = .25; // Numerical clearance, not a clinical spacing.

export function supportMeshOnTable(pose: PosedElbow, geometry: Geometry) {
 // This solver only moves a shared mesh. A registered density/exterior
 // requires its own transform-aware solver, not a separate skin adjustment.
 if (geometry.beam !== 'vertical' || pose.abdomenPose || pose.densityRoomSkin || pose.densityRoomContext) {
  return {pose, correctionMm:0};
 }
 let correctionMm = 0;
 for (const support of [detectorHousing(geometry), roomTabletop(geometry,false)]) {
  // Use complete triangles, including internal geometry if joint
  // deformation puts it outside the generated envelope.
  const nearest = nearestSkinInFootprint(pose.positions,support);
  if (nearest) correctionMm = Math.max(correctionMm, support.centre[2]+support.size[2]/2+MESH_TABLE_MARGIN_MM-nearest[2]);
 }
 if (!correctionMm) return {pose,correctionMm};
 const positions=pose.positions.slice();
 for (let i=2;i<positions.length;i+=3) positions[i]+=correctionMm;
 return {pose:{...pose,positions},correctionMm};
}
