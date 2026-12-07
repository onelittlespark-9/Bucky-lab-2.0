import type {AbdomenPose} from './abdomen-density';
import type {Field} from './manual-exposure';
import {receptorPoint} from './room-surface-projection';

type V=[number,number,number];
type Bounds={x0:number;x1:number;y0:number;y1:number;z0:number;z1:number};
const abdominalStructures=[
 ['kidney_left','Left kidney'],
 ['kidney_right','Right kidney'],
 ['urinary_bladder','Bladder'],
] as const;
export type AbdomenLandmark={id:typeof abdominalStructures[number][0];name:string;bounds:Bounds};
export type AbdomenFieldLandmark=Pick<AbdomenLandmark,'id'|'name'>&{field:Field};

export const ABDOMEN_SOURCE_COVERAGE_LIMIT='The source starts through the lower hip bones and does not verify the pubic symphysis. Opening the jaws cannot recover anatomy missing from the source.';

export function parseAbdomenLandmarks(source:unknown,dimensions:V,zStart:unknown):readonly AbdomenLandmark[]|undefined{
 if(!source||typeof source!=='object'||typeof zStart!=='number'||!Number.isInteger(zStart)||zStart<0)return;
 const record=source as Record<string,unknown>;
 const landmarks:AbdomenLandmark[]=[];
 const axes=['x','y','z'] as const;
 for(const [id,name] of abdominalStructures){
  const raw=record[id];
  if(!raw||typeof raw!=='object')return;
  const b=raw as Partial<Bounds>;
  const points:Bounds={x0:0,x1:0,y0:0,y1:0,z0:0,z1:0};
  for(let j=0;j<3;j++){
   const a=axes[j],lo=b[a+'0' as keyof Bounds],hi=b[a+'1' as keyof Bounds],offset=j===2?zStart:0;
   if(typeof lo!=='number'||typeof hi!=='number'||!Number.isInteger(lo)||!Number.isInteger(hi)||lo<offset||hi<lo||hi-offset>=dimensions[j])return;
   points[a+'0' as keyof Bounds]=lo-offset;
   points[a+'1' as keyof Bounds]=hi-offset;
  }
  landmarks.push({id,name,bounds:points});
 }
 return landmarks;
}

export function projectAbdomenLandmarks(p:AbdomenPose,w:number,h:number,sidMm:number,tubeAngleDeg:number):readonly AbdomenFieldLandmark[]|undefined{
 const d=p.density;
 if(!d.abdomenLandmarks)return;
 const geometry={sidMm,sourceDistanceMm:sidMm,detectorWidthMm:w,detectorHeightMm:h,tubeAngleDeg,beam:'vertical' as const,field:{x:0,y:0,width:0,height:0}};
 const [sx,sy,sz]=d.spacingMm,[cx,cy,cz]=d.centre;
 return d.abdomenLandmarks.map(({id,name,bounds:b})=>{
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(const vx of [b.x0-.5,b.x1+.5])for(const vy of [b.y0-.5,b.y1+.5])for(const vz of [b.z0-.5,b.z1+.5]){
   // Same registered forward transform inverted by abdomenRayPose:
   // source x is opposite receptor x; source z is superior.
   const x=-(vx-cx)*sx,y=(vz-cz)*sz,z=(vy-cy)*sy;
   const [rx,ry]=receptorPoint([p.x+x*p.cos-z*p.sin,p.y+y,p.z+x*p.sin+z*p.cos],geometry);
   x0=Math.min(x0,w/2+rx);x1=Math.max(x1,w/2+rx);y0=Math.min(y0,h/2-ry);y1=Math.max(y1,h/2-ry);
  }
  return {id,name,field:{x:x0,y:y0,width:x1-x0,height:y1-y0}};
 });
}

export function abdomenLandmarkField(landmarks:readonly AbdomenFieldLandmark[]):Field{
 const x=Math.min(...landmarks.map(({field:f})=>f.x)),y=Math.min(...landmarks.map(({field:f})=>f.y));
 return {x,y,width:Math.max(...landmarks.map(({field:f})=>f.x+f.width))-x,height:Math.max(...landmarks.map(({field:f})=>f.y+f.height))-y};
}
