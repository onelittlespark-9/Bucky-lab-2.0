import {createAcquisitionState,projectionOptions,type AcquisitionInput,type RegionalGeometry} from './acquisition-geometry';
import type {RadiographicPosition} from './radiographic-positions';
import type {CollimatorEdges,ProjectionOptions} from './drr';

export interface WorkspaceField {x:number;y:number;width:number;height:number}
const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));

/** Map legacy projection-preset controls to a fixed physical receptor. */
export function detectorField(position:RadiographicPosition,edges:CollimatorEdges,beamX:number,beamY:number):WorkspaceField {
 const p=position.startingField,w=Math.max(1,100-p.left-p.right),h=Math.max(1,100-p.top-p.bottom);
 return {x:(edges.left+beamX-p.left-p.centreX)*100/w,
         y:(edges.top+beamY-p.top-p.centreY)*100/h,
         width:Math.max(0,100-edges.left-edges.right)*100/w,
         height:Math.max(0,100-edges.top-edges.bottom)*100/h};
}

/** DRR traverses rows inferior-to-superior and flips them for display. */
export function detectorMask(f:WorkspaceField):CollimatorEdges {
 return {left:clamp(f.x,0,100),right:clamp(100-f.x-f.width,0,100),
         top:clamp(100-f.y-f.height,0,100),bottom:clamp(f.y,0,100)};
}

/** Teaching defaults; receptor choice may vary by patient and department. */
export function regionalDetectorCm(position:RadiographicPosition):readonly[number,number]{
 const small:Record<string,readonly[number,number]>={'Cervical spine':[24,30],'Facial bones':[18,24],Shoulder:[24,30],Elbow:[24,30],Forearm:[24,30],Wrist:[18,24],Hand:[18,24],Hip:[24,30],Knee:[24,30],Ankle:[18,24],Foot:[24,30]};
 const [short,long]=small[position.region]??[35,43];return position.detector==='landscape'?[long,short]:[short,long];
}

export function workspaceProjection(input:AcquisitionInput&{regionalGeometry:RegionalGeometry}):ProjectionOptions {
 const state=createAcquisitionState(input),b=input.regionalGeometry.sourceBounds;
 const [detectorWidthCm,detectorHeightCm]=regionalDetectorCm(input.position);
 return {...projectionOptions(state),detectorWidthCm,detectorHeightCm,regionalPivot:true,
   sourceCentreVoxel:input.regionalGeometry.targetCentreVoxel??[(b.x0+b.x1)/2,(b.y0+b.y1)/2,(b.z0+b.z1)/2],
   centreXPercent:0,centreYPercent:0,
   collimation:detectorMask(detectorField(input.position,input.collimation,input.beamXPercent,input.beamYPercent))};
}
