import type {PosedElbow} from './mesh-elbow';
import {detectorHousing,type RoomGeometry,type RoomPoint} from './room-geometry';

// Small numerical margin, not a prescribed clinical patient-to-detector gap.
export const REVIEW_DETECTOR_MARGIN_MM=1;
type Detector=Pick<RoomGeometry,'detectorWidthMm'|'detectorHeightMm'>;

type FiniteSupport={centre:RoomPoint;size:RoomPoint};
/** Exact nearest depth in a finite support footprint. Depth is affine
 * on each triangle, so clipping the complete polygon matters at edges. */
export function nearestSkinInFootprint(a:Float32Array,{centre,size}:FiniteSupport,layers?:Uint16Array,skin?:number):RoomPoint|null{
 const hx=size[0]/2,hy=size[1]/2;
 const left=centre[0]-hx,right=centre[0]+hx,bottom=centre[1]-hy,top=centre[1]+hy;
 const planes=[[0,1,right],[0,-1,-left],[1,1,top],[1,-1,-bottom]];
 let nearest:RoomPoint|null=null;
 for(let j=0;j<a.length;j+=9){
  if(layers&&layers[j/9]!==skin)continue;
  const  x0=a[j],x1=a[j+3],x2=a[j+6], y0=a[j+1],y1=a[j+4],y2=a[j+7];
  if(Math.min(x0,x1,x2)>right||Math.max(x0,x1,x2)<left||Math.min(y0,y1,y2)>top||Math.max(y0,y1,y2)<bottom)continue;
  if(nearest&&Math.min(a[j+2],a[j+5],a[j+8])>=nearest[2])continue;
  let poly:RoomPoint[]=[[x0,y0,a[j+2]],[x1,y1,a[j+5]],[x2,y2,a[j+8]]];
  if(Math.min(x0,x1,x2)<left||Math.max(x0,x1,x2)>right||Math.min(y0,y1,y2)<bottom||Math.max(y0,y1,y2)>top){
   for(const [axis,sign,bound] of planes){
    const clipped:RoomPoint[]=[];
    for(let k=0;k<poly.length;k++){
     const p=poly[k],q=poly[(k+1)%poly.length],dp=bound-sign*p[axis],dq=bound-sign*q[axis];
     if(dp>=0)clipped.push(p);
     if((dp>=0)!==(dq>=0)){
      const t=dp/(dp-dq);
      clipped.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,p[2]+(q[2]-p[2])*t]);
     }
    }
    poly=clipped;
   }
  }
  for(const point of poly)if(!nearest||point[2]<nearest[2])nearest=point;
 }
 return nearest;
}
export function nearestLateralSkin(pose:PosedElbow,detector:Detector):RoomPoint|null{
 const skin=pose.chestLayerNames?.indexOf('skin')??-1;
 return skin<0?null:nearestSkinInFootprint(pose.positions,detectorHousing(detector),pose.layers,skin);
}
export function lateralHousingFront(detector:Detector):number{
 const {centre,size}=detectorHousing(detector);
 return centre[2]+size[2]/2;
}

/** Keep the room surface and attenuating tissues on the same rigid transform.
 * Explicit research entry point, never called on the production source. */
export function correctLateralReviewContact(pose:PosedElbow,detector:Detector){
 const nearest=nearestLateralSkin(pose,detector);
 const correctionMm=nearest?Math.max(0,lateralHousingFront(detector)+REVIEW_DETECTOR_MARGIN_MM-nearest[2]):0;
 if(!correctionMm)return {pose,correctionMm};
 const positions=pose.positions.slice();
 for(let i=2;i<positions.length;i+=3)positions[i]+=correctionMm;
 return {pose:{...pose,positions},correctionMm};
}
