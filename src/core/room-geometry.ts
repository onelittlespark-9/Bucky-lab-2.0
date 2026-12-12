import type {WorkspaceField} from './detector-workspace';
export interface RoomGeometry {
 sidMm:number;detectorWidthMm:number;detectorHeightMm:number;tubeAngleDeg:number;
 sourceDistanceMm:number;field:WorkspaceField;beam:'horizontal'|'vertical';parallel?:boolean;
}
export type RoomPoint=[number,number,number];

/** Modelled detector housing, shared by the room and clearance validation. */
export function detectorHousing(g:Pick<RoomGeometry,'detectorWidthMm'|'detectorHeightMm'>):{centre:RoomPoint;size:RoomPoint}{
 return {centre:[0,0,-16],size:[g.detectorWidthMm+20,g.detectorHeightMm+20,32]};
}

/** Same finite tabletop used in the 3D room and patient support checks. */
export function roomTabletop(g:Pick<RoomGeometry,'detectorWidthMm'|'detectorHeightMm'|'beam'>,context:boolean):{centre:RoomPoint;size:RoomPoint}{
 const w=g.detectorWidthMm,h=g.detectorHeightMm,vertical=g.beam==='vertical';
 if(vertical&&context)return {centre:[0,0,-13],size:[Math.max(650,w+110),1850,24]};
 return {centre:[0,0,-42],size:[w+(vertical?260:70),h+(vertical?340:70),20]};
}

/** Support column used by the room; it extends beyond the detector face. */
export function roomSupportStand(g:Pick<RoomGeometry,'detectorHeightMm'|'beam'>):{centre:RoomPoint;size:RoomPoint}{
 const vertical=g.beam==='vertical';
 return {centre:[0,0,-178],size:[vertical?150:100,vertical?150:g.detectorHeightMm+300,260]};
}

/** Detector coordinates in mm: x right, y up, z towards the focal spot. */
export function fieldGeometry(g:RoomGeometry){
 const x=(percent:number)=>(percent/100-.5)*g.detectorWidthMm;
 const y=(percent:number)=>(.5-percent/100)*g.detectorHeightMm;
 const {field}=g;
 const left=x(field.x),right=x(field.x+field.width);
 const top=y(field.y),bottom=y(field.y+field.height);
 const source:RoomPoint=[0,-g.sourceDistanceMm*Math.tan(g.tubeAngleDeg*Math.PI/180),g.sidMm];
 const centre:RoomPoint=[(left+right)/2,(top+bottom)/2,0];
 const corners:RoomPoint[]=[[left,top,0],[right,top,0],[right,bottom,0],[left,bottom,0]];
 const rayOrigin=(p:RoomPoint):RoomPoint=>g.parallel?[p[0],p[1]+source[1],source[2]]:source;
 // At z=0 the footprint equals the collimator rectangle. In a divergent
 // beam its edges converge on the focal spot as depth increases.
 function containsPoint(px:number,py:number,pz:number){
  if(pz<0||pz>=source[2])return false;
  const t=pz/source[2],widthScale=g.parallel?1:1-t;
  const relativeY=py-t*source[1];
  return px>=left*widthScale&&px<right*widthScale&&
   relativeY<=top*widthScale&&relativeY>bottom*widthScale;
 }
 return {source,centre,corners,rayOrigin,containsPoint};
}

export function roomBeam(g:RoomGeometry){
 const {source,centre,corners}=fieldGeometry(g);
 const [topLeft,topRight,bottomRight]=corners;
 return {sourceOffsetMm:-source[1],fieldTopMm:-topLeft[1],fieldBottomMm:-bottomRight[1],
  fieldCentreMm:-centre[1],fieldWidthMm:topRight[0]-topLeft[0],fieldHeightMm:topLeft[1]-bottomRight[1]};
}
