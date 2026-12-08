import type {ShoulderSide} from './adapted-shoulder';

export const AXILLARY_SHOULDER_ID='shoulder-axillary-supine-setup';
export const AXILLARY_SHOULDER_TITLE='Supine axillary shoulder · Inferosuperior';
export const AXILLARY_PANEL_WIDTH=240;
type Point=[number,number]; // transverse and cranial in patient coordinates
export type AxillarySetup={medialAngleDeg:number;receptorOffset:number};
export const initialAxillarySetup:AxillarySetup={medialAngleDeg:15,receptorOffset:40};
const JOINT_X=145,SOURCE_X=390,SOURCE_Y=-520,DETECTOR_Y=105;
const rad=Math.PI/180;

export function axillaryShoulderGeometry(side:ShoulderSide,setup:AxillarySetup){
 const sign=side==='Left'?1:-1,tangent=Math.tan(setup.medialAngleDeg*rad);
 const source:Point=[sign*SOURCE_X,SOURCE_Y],joint:Point=[sign*JOINT_X,0];
 // A supine patient is drawn in patient coordinates. Cranial is toward
 // the head on the table, not a tube tilted upward in the physical room.
 const receptor:Point=[sign*(JOINT_X+setup.receptorOffset),DETECTOR_Y];
 const xAt=(y:number)=>source[0]-sign*(y-source[1])*tangent;
 const atJoint:Point=[xAt(0),0],impact:Point=[xAt(DETECTOR_Y),DETECTOR_Y];
 const jointMiss=Math.abs(atJoint[0]-joint[0]),detectorMiss=Math.abs(impact[0]-receptor[0]);
 return {source,joint,receptor,atJoint,impact,jointMiss,detectorMiss,hits:detectorMiss<=AXILLARY_PANEL_WIDTH/2,
  aligned:jointMiss<=8&&detectorMiss<=8};
}

export function workedAxillarySetup():AxillarySetup{
 const medialAngleDeg=Math.atan2(SOURCE_X-JOINT_X,-SOURCE_Y)/rad;
 return {medialAngleDeg,receptorOffset:-DETECTOR_Y*Math.tan(medialAngleDeg*rad)};
}
