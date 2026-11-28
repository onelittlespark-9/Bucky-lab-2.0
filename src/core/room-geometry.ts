import type {WorkspaceField} from './detector-workspace';
export interface RoomGeometry {
 sidMm:number;detectorWidthMm:number;detectorHeightMm:number;tubeAngleDeg:number;
 sourceDistanceMm:number;field:WorkspaceField;beam:'horizontal'|'vertical';parallel?:boolean;
}
export function roomBeam(g:RoomGeometry){
 const angle=g.tubeAngleDeg*Math.PI/180;
 const sourceOffsetMm=g.sourceDistanceMm*Math.tan(angle);
 const toMm=(percent:number)=> (percent/100-.5)*g.detectorHeightMm;
 return {sourceOffsetMm,fieldTopMm:toMm(g.field.y),fieldBottomMm:toMm(g.field.y+g.field.height),
 fieldCentreMm:toMm(g.field.y+g.field.height/2),fieldWidthMm:g.field.width*g.detectorWidthMm/100,
 fieldHeightMm:g.field.height*g.detectorHeightMm/100};
}
