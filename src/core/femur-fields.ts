import {detectorSampleBounds} from './detector-aperture';
import {receptorPoint} from './room-surface-projection';
import type {Field} from './manual-exposure';
import type {PosedElbow} from './mesh-elbow';

export type FemurField='proximal'|'distal';
export const femurFieldLabel={proximal:'Proximal (hip end)',distal:'Distal (knee end)'} as const;
export const femurStartingY=(part:FemurField)=>part==='proximal'?-105:105;

// Both exposures retain the same anatomy. Select overlapping sections of the
// registered shaft for guidance; never remove the other end from the scene.
export function femurFieldTarget(pose:PosedElbow,names:readonly string[],part:FemurField,w:number,h:number,sidCm:number,tubeAngleDeg:number){
 const femur=names.indexOf('ta2-1360.l'),hip=names.indexOf('ta2-1307.l'),patella=names.indexOf('ta2-1390.l'),tibia=names.indexOf('ta2-1397.l');
 if(Math.min(femur,hip,patella,tibia)<0)return null;
 const p=pose.positions;
 let low=Infinity,high=-Infinity;
 for(let i=0;i<pose.layers.length;i++)if(pose.layers[i]===femur)
  for(let j=i*9+1;j<i*9+9;j+=3){low=Math.min(low,p[j]);high=Math.max(high,p[j]);}
 if(!(low<high))return null;
 const mid=(low+high)/2,margin=(high-low)*.12;
 const overlap:[number,number]=[mid-margin,mid+margin];
 const g={sidMm:sidCm*10,sourceDistanceMm:sidCm*10,detectorWidthMm:w,detectorHeightMm:h,tubeAngleDeg,beam:'vertical' as const,field:{x:0,y:0,width:w,height:h}};
 let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
 function include(point:[number,number,number]){
  const [x,y]=receptorPoint(point,g);
  x0=Math.min(x0,w/2+x);x1=Math.max(x1,w/2+x);
  y0=Math.min(y0,h/2-y);y1=Math.max(y1,h/2-y);
 }
 for(let i=0;i<pose.layers.length;i++){
  const layer=pose.layers[i];
  const band=layer===femur?(part==='proximal'?[overlap[0],Infinity]:[-Infinity,overlap[1]]):
   part==='proximal'&&layer===hip?[high-42,high+35]:
   part==='distal'&&(layer===patella||layer===tibia)?[low-30,low+65]:null;
  if(!band)continue;
  for(let k=0;k<3;k++){
   const a=i*9+k*3,b=i*9+((k+1)%3)*3,ay=p[a+1],by=p[b+1];
   if(ay>=band[0]&&ay<=band[1])include([p[a],ay,p[a+2]]);
   // Include real triangle intersections with the overlap planes. A mesh
   // vertex need not sit exactly at a desired shaft landmark.
   for(const limit of band)if(limit>Math.min(ay,by)&&limit<Math.max(ay,by)){
    const t=(limit-ay)/(by-ay);include([p[a]+t*(p[b]-p[a]),limit,p[a+2]+t*(p[b+2]-p[a+2])]);
   }
  }
 }
 if(!(x0<x1&&y0<y1))return null;
 const field:Field={x:x0-8,y:y0-8,width:x1-x0+16,height:y1-y0+16};
 return {field,overlap,basis:'Projected source femur, adjacent joint landmarks and an 8 mm margin. Coverage applies to this field only.'};
}

/** The projected teaching target includes a margin. Judge it against the
 * detector cells actually sampled, not the continuous collimator outline. */
export function assessFemurCapture(target:Field,field:Field,w:number,h:number){
 const areas=(x0:number,y0:number,x1:number,y1:number)=>[
  ...(target.x<x0?['left']:[]),...(target.x+target.width>x1?['right']:[]),
  ...(target.y<y0?['top']:[]),...(target.y+target.height>y1?['bottom']:[]),
 ];
 const off=areas(0,0,w,h);
 if(off.length)return {status:'off-detector' as const,edges:off};
 const {x0,y0,x1,y1}=detectorSampleBounds(field,w,h);
 const edges=areas(x0,y0,x1,y1);
 return {status:edges.length?'jaw-cutoff' as const:'fits' as const,edges};
}
