import type{ProjectionOptions,ProjectionView}from'./drr';
import type{PatientSex}from'./patients';
import type{FullBodyPose,RadiographicPosition}from'./radiographic-positions';
export type Vec3=readonly[number,number,number];
export interface CollimationEdges{left:number;right:number;top:number;bottom:number}
export interface ScreenPatientRegistration{headY:number;pelvisY:number;leftShoulderX:number;rightShoulderX:number}
export interface SourcePatientAnchors{headZ:number;pelvisZ:number;leftShoulderX:number;rightShoulderX:number}
export interface RegionalGeometry{targetCentreVoxel?:[number,number,number];sourceBounds:{x0:number;x1:number;y0:number;y1:number;z0:number;z1:number};sourcePatient:{dimensions:[number,number,number]};sourceAnchors:SourcePatientAnchors}
export interface AcquisitionState{examination:{id:string;region:string;projection:string;view:ProjectionView;patientSex:PatientSex};patient:{pose:FullBodyPose;translationPercent:Vec3;rotationDeg:Vec3};detector:{orientation:'portrait'|'landscape';dimensionsCm:readonly[number,number];centreMm:Vec3;normal:Vec3;up:Vec3};source:{positionMm:Vec3;sidCm:number;tubeAngleDeg:number;centralRayTargetMm:Vec3};beam:{centrePercent:readonly[number,number];collimation:CollimationEdges;sourceCentreVoxel?:Vec3};exposure:{kVp:number;mAs:number}}
export interface AcquisitionInput{position:RadiographicPosition;patientSex:PatientSex;bodyYawDeg:number;patientXPercent:number;patientYPercent:number;beamXPercent:number;beamYPercent:number;tubeAngleDeg:number;sidCm:number;kVp:number;mAs:number;collimation:CollimationEdges;regionalGeometry?:RegionalGeometry;screenRegistration?:ScreenPatientRegistration|null;regionalWorkspace?:boolean;spacingMm?:Vec3}
export function projectionView(projection:string):ProjectionView{const value=projection.trim().toUpperCase();return value.includes('LATERAL')?'LATERAL':value.startsWith('AP')||value.includes('ODONTOID')||value.includes('MORTISE')?'AP':'PA'}
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const map=(v:number,a0:number,a1:number,b0:number,b1:number)=>Math.abs(a1-a0)<1e-6?(b0+b1)/2:b0+(v-a0)/(a1-a0)*(b1-b0);

/**
 * Build one acquisition geometry from the displayed light field and the canonical source patient.
 * When rendered-patient landmarks are available, screen coordinates are registered directly to
 * homologous CT landmarks. The regional box remains the fallback/coverage contract only.
 */
export function createAcquisitionState(input:AcquisitionInput):AcquisitionState{
 const{position}=input,view=projectionView(position.projection),lateral=view==='LATERAL',landscape=position.detector==='landscape',dimensionsCm=landscape?[43,35]as const:[35,43]as const;
 const preset=position.startingField,presetW=Math.max(1,100-preset.left-preset.right),presetH=Math.max(1,100-preset.top-preset.bottom),currentW=Math.max(1,100-input.collimation.left-input.collimation.right),currentH=Math.max(1,100-input.collimation.top-input.collimation.bottom);
 const presetCx=preset.left+presetW/2+preset.centreX,presetCy=preset.top+presetH/2+preset.centreY,currentCx=input.collimation.left+currentW/2+input.beamXPercent,currentCy=input.collimation.top+currentH/2+input.beamYPercent,screenDx=currentCx-presetCx,screenDy=currentCy-presetCy;
 const centreX=screenDx/presetW*100-input.patientXPercent,centreY=screenDy/presetH*100-input.patientYPercent,beamW=clamp(currentW/presetW*100,4,100),beamH=clamp(currentH/presetH*100,4,100);
 // Collimation describes beam size. Do not move the detector mask when the tube/light field is
 // re-centred; anatomical targeting is handled by sourceCentreVoxel below.
 const localCollimation={left:(100-beamW)/2,right:(100-beamW)/2,top:(100-beamH)/2,bottom:(100-beamH)/2};
 let sourceCentreVoxel:Vec3|undefined;
 if(input.regionalGeometry){
  const{sourceBounds:b,sourcePatient:s,sourceAnchors:a}=input.regionalGeometry,[dx,dy,dz]=s.dimensions,baseX=(b.x0+b.x1)/2,baseY=(b.y0+b.y1)/2,baseZ=(b.z0+b.z1)/2,r=input.screenRegistration;
  if(!input.regionalWorkspace&&r&&position.region==='Chest'){
   // Thoracic registration uses torso landmarks; extrapolating these to limbs is invalid. Sorting makes the mapping robust to PA/AP mirroring.
   const screenL=Math.min(r.leftShoulderX,r.rightShoulderX),screenR=Math.max(r.leftShoulderX,r.rightShoulderX),ctL=Math.min(a.leftShoulderX,a.rightShoulderX),ctR=Math.max(a.leftShoulderX,a.rightShoulderX);
   const z=clamp(map(currentCy-input.patientYPercent,r.headY,r.pelvisY,a.headZ,a.pelvisZ),-dz*.25,dz*1.25);
   if(lateral){
    const y=clamp(baseY+screenDx/100*dy,-dy*.25,dy*1.25);sourceCentreVoxel=[baseX,y,z];
   }else{
    const x=clamp(map(currentCx-input.patientXPercent,screenL,screenR,ctL,ctR),-dx*.25,dx*1.25);sourceCentreVoxel=[x,baseY,z];
   }
  }else if(input.regionalWorkspace&&input.spacingMm){
   const [sx,sy,sz]=input.spacingMm;
   sourceCentreVoxel=lateral?[baseX,baseY+screenDx/presetW*dimensionsCm[0]*10/sy,baseZ+screenDy/presetH*dimensionsCm[1]*10/sz]:[baseX+screenDx/presetW*dimensionsCm[0]*10/sx,baseY,baseZ+screenDy/presetH*dimensionsCm[1]*10/sz];
  }else{
   // Fallback for validation/initial mount before the articulated-patient landmarks are measured.
   sourceCentreVoxel=lateral?[baseX,baseY+screenDx/presetW*(b.y1-b.y0+1),baseZ-screenDy/presetH*(b.z1-b.z0+1)]:[baseX+screenDx/presetW*(b.x1-b.x0+1),baseY,baseZ-screenDy/presetH*(b.z1-b.z0+1)];
  }
 }
 const sidMm=input.sidCm*10,angle=Math.tan(input.tubeAngleDeg*Math.PI/180)*sidMm,detector={orientation:position.detector,dimensionsCm,centreMm:[0,0,0]as Vec3,normal:(view==='LATERAL'?[1,0,0]:[0,view==='PA'?1:-1,0])as Vec3,up:[0,0,1]as Vec3},sourcePosition:Vec3=view==='LATERAL'?[-sidMm,0,-angle]:[0,(view==='PA'?1:-1)*sidMm,-angle];
 return{examination:{id:position.id,region:position.region,projection:position.projection,view,patientSex:input.patientSex},patient:{pose:position.pose,translationPercent:[input.patientXPercent,input.patientYPercent,0],rotationDeg:[position.pose.bodyPitch,((input.bodyYawDeg-position.pose.bodyYaw+540)%360)-180,position.pose.bodyRoll]},detector,source:{positionMm:sourcePosition,sidCm:input.sidCm,tubeAngleDeg:input.tubeAngleDeg,centralRayTargetMm:[centreX/100*dimensionsCm[0]*10,0,centreY/100*dimensionsCm[1]*10]},beam:{centrePercent:[centreX,centreY],collimation:localCollimation,sourceCentreVoxel},exposure:{kVp:input.kVp,mAs:input.mAs}}
}
export function projectionOptions(state:AcquisitionState,seed=17):ProjectionOptions{return{view:state.examination.view,stepVoxels:3,patientXPercent:state.patient.translationPercent[0],patientYPercent:state.patient.translationPercent[1],kVp:state.exposure.kVp,mAs:state.exposure.mAs,sidCm:state.source.sidCm,rotationDeg:state.patient.rotationDeg[1],collimation:{...state.beam.collimation},centreXPercent:state.beam.centrePercent[0],centreYPercent:state.beam.centrePercent[1],sourceCentreVoxel:state.beam.sourceCentreVoxel?tup(state.beam.sourceCentreVoxel):undefined,tubeAngleDeg:state.source.tubeAngleDeg,detectorWidthCm:state.detector.dimensionsCm[0],detectorHeightCm:state.detector.dimensionsCm[1],seed}}
function tup(v:Vec3):[number,number,number]{return[v[0],v[1],v[2]]}
