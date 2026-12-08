import {projectElbow,type ElbowSettings,type PosedElbow} from '../../src/core/mesh-elbow';
import {RADIOGRAPHIC_POSITIONS} from '../../src/core/radiographic-positions';

export const receptor={width:430,height:350};
const {kVp,mAs,grid}=RADIOGRAPHIC_POSITIONS.find(x=>x.id==='pelvis-ap')!.exposure;
export type ReviewScatter='baseline'|'transmitted';
export function reviewSettings(rotation:number,patientX:number,patientY:number,scatter:ReviewScatter='baseline'):ElbowSettings{
 return {view:'AP',rotation,flexion:0,patientX,patientY,kVp,mAs,sidCm:110,tubeAngleDeg:0,
  field:{x:0,y:0,...receptor},detector:{grid:!!grid,seed:2,scatterStrength:.08,
   scatterModel:scatter==='transmitted'?'transmitted-single-scatter':undefined}};
}
export function exposeReview(pose:PosedElbow,settings:ElbowSettings){
 return projectElbow({triangles:[],medial:[0,0,0],lateral:[1,0,0]},settings,pose,receptor);
}
