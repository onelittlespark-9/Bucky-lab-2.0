// Educational side elevation of the published forward-lean configuration.
// Virtual dimensions and horizontal ray are schematic, not prescribed.
export const UPRIGHT_AXIAL_ID='shoulder-upright-forward-lean-setup';
export const UPRIGHT_AXIAL_TITLE='Upright detector · Forward-lean axial shoulder';
export const UPRIGHT_AXIAL_SOURCE='https://revistasccot.org/index.php/rccot/article/view/184';
const DEG=Math.PI/180, PELVIS_Y=900, TORSO_MM=500;
export const UPRIGHT_AXIAL_PANEL=300;
export type UprightAxialSetup={leanDeg:number;stanceGap:number;sourceDistance:number;tubeHeight:number;receptorHeight:number};
export const startingUprightAxial:UprightAxialSetup={leanDeg:32,stanceGap:95,sourceDistance:2100,tubeHeight:1160,receptorHeight:1430};
export function uprightAxialGeometry(s:UprightAxialSetup){
 // Coordinates are distance forward of the detector and height above floor.
 const a=s.leanDeg*DEG,shoulderY=PELVIS_Y+TORSO_MM*Math.cos(a),shoulderZ=s.stanceGap+TORSO_MM*Math.sin(a);
 const beamMiss=Math.abs(shoulderY-s.tubeHeight),receptorMiss=Math.abs(s.tubeHeight-s.receptorHeight);
 const hits=receptorMiss<=UPRIGHT_AXIAL_PANEL/2;
 const sourceToShoulder=s.sourceDistance-shoulderZ;
 const magnification=sourceToShoulder>0?s.sourceDistance/sourceToShoulder:null;
 return {pelvisY:PELVIS_Y,shoulderY,shoulderZ,beamMiss,receptorMiss,hits,magnification,aligned:hits&&beamMiss<=10&&receptorMiss<=10&&Math.abs(s.leanDeg-60)<=3};
}
export function workedUprightAxial():UprightAxialSetup{
 const s={...startingUprightAxial,leanDeg:60};
 const y=uprightAxialGeometry(s).shoulderY;
 return {...s,tubeHeight:y,receptorHeight:y};
}
