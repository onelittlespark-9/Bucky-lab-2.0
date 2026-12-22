import {detectorSampleBounds} from './detector-aperture';
import type {Field} from './manual-exposure';
import type {ElbowSettings,PosedElbow} from './mesh-elbow';
import {receptorPoint} from './room-surface-projection';

export const PA_LUNG_MARGIN_MM=6;
export const PA_RIB_MARGIN_MM=6;
export const PA_FIELD_BASIS='Projected lung apices and bases, plus lateral rib-cage bounds within that height, with a small simulator margin. Breathing is not simulated.';

type LungBounds={side:'Left'|'Right';field:Field};
export type PaChestField={field:Field;lungs:readonly LungBounds[];lateralBounds?:{left:number;right:number}};

export function paChestField(pose:PosedElbow,w:number,h:number,s:ElbowSettings):PaChestField|null{
 const names=pose.chestLayerNames;
 const sides=['Left','Right'] as const;
 const indices=[names?.indexOf('lung_l')??-1,names?.indexOf('lung_r')??-1];
 if(indices.some(i=>i<0))return null;
 const sid=Math.max(700,(s.sidCm??180)*10);
 const geometry={sidMm:sid,sourceDistanceMm:sid,detectorWidthMm:w,detectorHeightMm:h,beam:'horizontal' as const,tubeAngleDeg:s.tubeAngleDeg??0,field:s.field};
 const bounds=sides.map(()=>({x0:Infinity,x1:-Infinity,y0:Infinity,y1:-Infinity}));
 const p=pose.positions;
 for(let i=0;i<pose.layers.length;i++){
  const layer=pose.layers[i],side=layer===indices[0]?0:layer===indices[1]?1:-1;
  if(side<0)continue;
  const b=bounds[side];
  for(let j=i*9;j<i*9+9;j+=3){
   const [rx,ry]=receptorPoint([p[j],p[j+1],p[j+2]],geometry);
   const x=w/2+rx,y=h/2-ry;
   b.x0=Math.min(b.x0,x);b.x1=Math.max(b.x1,x);b.y0=Math.min(b.y0,y);b.y1=Math.max(b.y1,y);
  }
 }
 if(bounds.some(b=>!(b.x1>b.x0&&b.y1>b.y0)))return null;
 const lungs=bounds.map((b,i)=>({side:sides[i],field:{x:b.x0,y:b.y0,width:b.x1-b.x0,height:b.y1-b.y0}}));
 // The inferior edge follows the distal lung bounds, not the abdominal
 // skin or the lower ribs which extend below the diaphragm. Round outward
 // to detector-cell edges so a percent/mm conversion cannot clip a landmark.
 const y=Math.floor(Math.min(...bounds.map(b=>b.y0))-PA_LUNG_MARGIN_MM);
 const bottom=Math.ceil(Math.max(...bounds.map(b=>b.y1))+PA_LUNG_MARGIN_MM);
 let left=Math.min(...bounds.map(b=>b.x0)),right=Math.max(...bounds.map(b=>b.x1));
 // The lateral chest is wider than the lungs. Clip projected rib edges to
 // the apex-to-base slab; exclude scapulae, arms and subdiaphragmatic ribs.
 const ribIndices=new Set((names??[]).flatMap((n,i)=>/^ta2-(?:1107|1111|x-[a-z]+-rib)\.[lr]$/.test(n)?[i]:[]));
 for(let i=0;i<pose.layers.length;i++){
  if(!ribIndices.has(pose.layers[i]))continue;
  const triangle=Array.from({length:3},(_,k)=>{
   const j=i*9+k*3,[rx,ry]=receptorPoint([p[j],p[j+1],p[j+2]],geometry);
   return [w/2+rx,h/2-ry];
  });
  const include=(x:number)=>{left=Math.min(left,x);right=Math.max(right,x)};
  for(let k=0;k<3;k++){
   const a=triangle[k],b=triangle[(k+1)%3];
   if(a[1]>=y&&a[1]<=bottom)include(a[0]);
   for(const edge of [y,bottom])if((a[1]<edge&&b[1]>edge)||(b[1]<edge&&a[1]>edge))include(a[0]+(b[0]-a[0])*(edge-a[1])/(b[1]-a[1]));
  }
 }
 const x=Math.floor(left-PA_RIB_MARGIN_MM),end=Math.ceil(right+PA_RIB_MARGIN_MM);
 return {lungs,lateralBounds:ribIndices.size?{left,right}:undefined,field:{x,y,width:end-x,height:bottom-y}};
}

export function checkPaChestField(target:PaChestField,field:Field,w:number,h:number){
 // Report captured detector cells, not the continuous light edge.
 const {x0:left,y0:top,x1:right,y1:bottom}=detectorSampleBounds(field,w,h);
 const includes=(f:Field)=>f.x>=left&&f.y>=top&&f.x+f.width<=right&&f.y+f.height<=bottom;
 const open=field.width>0&&field.height>0&&right>left&&bottom>top;
 const lungs=target.lungs.map(({side,field:f})=>({
  side,offReceptor:f.x<0||f.y<0||f.x+f.width>w||f.y+f.height>h,
  apexCut:open&&f.y<top,baseCut:open&&f.y+f.height>bottom,
  sideCut:open&&(f.x<left||f.x+f.width>right),
 }));
 const lowest=Math.max(...target.lungs.map(({field:f})=>f.y+f.height));
 const allLungsFit=open&&target.lungs.every(({field:f})=>includes(f));
 return {open,lungs,allLungsFit,lateralRibCut:!!target.lateralBounds&&open&&(target.lateralBounds.left<left||target.lateralBounds.right>right),marginFits:open&&includes(target.field),
  belowLungsMm:allLungsFit?bottom-lowest:null};
}
