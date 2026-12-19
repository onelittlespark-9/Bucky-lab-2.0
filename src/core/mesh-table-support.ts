import {nearestSkinInFootprint} from './lateral-detector-contact';
import type {PosedElbow} from './mesh-elbow';
import {detectorHousing,roomTabletop,type RoomGeometry} from './room-geometry';

type Geometry = Pick<RoomGeometry,'detectorWidthMm'|'detectorHeightMm'|'beam'>;
export const MESH_TABLE_MARGIN_MM = .25; // Numerical clearance, not a clinical spacing.

export function supportMeshOnTable(pose: PosedElbow, geometry: Geometry) {
 return alignMeshToTable(pose,geometry,MESH_TABLE_MARGIN_MM,false);
}

/** Seat the rotated foot on the finite equipment. The 8 mm gap is the
 * existing neutral foot model offset, not a clinical technique setting. */
export function seatFootOnTable(pose: PosedElbow, geometry: Geometry) {
 return alignMeshToTable(pose,geometry,8,true);
}

/** A long limb's globally nearest point may be outside the selected detector.
 * Settle the same posed anatomy on whichever finite support it actually overlaps. */
export function seatLongLimbOnTable(pose: PosedElbow, geometry: Geometry) {
 return alignMeshToTable(pose,geometry,MESH_TABLE_MARGIN_MM,true);
}

export const seatFemurOnTable=seatLongLimbOnTable;

function alignMeshToTable(pose: PosedElbow, geometry: Geometry, marginMm:number, canLower:boolean) {
 // This solver only moves a shared mesh. A registered density/exterior
 // requires its own transform-aware solver, not a separate skin adjustment.
 if (geometry.beam !== 'vertical' || pose.abdomenPose || pose.densityRoomSkin || pose.densityRoomContext) {
  return {pose, correctionMm:0};
 }
 let correctionMm = canLower ? -Infinity : 0;
 for (const support of [detectorHousing(geometry), roomTabletop(geometry,false)]) {
  // Use complete triangles, including internal geometry if joint
  // deformation puts it outside the generated envelope.
  const nearest = nearestSkinInFootprint(pose.positions,support);
  if (nearest) correctionMm = Math.max(correctionMm, support.centre[2]+support.size[2]/2+marginMm-nearest[2]);
 }
 if (!Number.isFinite(correctionMm)||Math.abs(correctionMm)<1e-5) return {pose,correctionMm:0};
 const positions=pose.positions.slice();
 for (let i=2;i<positions.length;i+=3) positions[i]+=correctionMm;
 return {pose:{...pose,positions},correctionMm};
}
