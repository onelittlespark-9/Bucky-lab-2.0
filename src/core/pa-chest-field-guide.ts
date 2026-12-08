import type {Field} from './manual-exposure';
import type {ElbowSettings,PosedElbow} from './mesh-elbow';
import {receptorPoint} from './room-surface-projection';

export const PA_LUNG_MARGIN_MM=8;
export const PA_FIELD_BASIS='Projected bounds of both lungs in the posed source, with an 8 mm simulator margin. Breathing is not simulated.';

type LungBounds={side:'Left'|'Right';field:Field};
export type PaChestField={field:Field;lungs:readonly LungBounds[]};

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
 const x=Math.min(...bounds.map(b=>b.x0))-PA_LUNG_MARGIN_MM,y=Math.min(...bounds.map(b=>b.y0))-PA_LUNG_MARGIN_MM;
 return {lungs,field:{x,y,width:Math.max(...bounds.map(b=>b.x1))+PA_LUNG_MARGIN_MM-x,height:Math.max(...bounds.map(b=>b.y1))+PA_LUNG_MARGIN_MM-y}};
}

export function checkPaChestField(target:PaChestField,field:Field,w:number,h:number){
 // The simulated detector masks whole 1 mm pixels using integer indices.
 // Use the emitted pixel cells, intersected with the physical receptor.
 const left=Math.max(0,Math.ceil(field.x)),top=Math.max(0,Math.ceil(field.y));
 const right=Math.min(w,Math.ceil(field.x+field.width)),bottom=Math.min(h,Math.ceil(field.y+field.height));
 const includes=(f:Field)=>f.x>=left&&f.y>=top&&f.x+f.width<=right&&f.y+f.height<=bottom;
 const open=field.width>0&&field.height>0&&right>left&&bottom>top;
 const lungs=target.lungs.map(({side,field:f})=>({
  side,offReceptor:f.x<0||f.y<0||f.x+f.width>w||f.y+f.height>h,
  apexCut:open&&f.y<top,baseCut:open&&f.y+f.height>bottom,
  sideCut:open&&(f.x<left||f.x+f.width>right),
 }));
 const lowest=Math.max(...target.lungs.map(({field:f})=>f.y+f.height));
 const allLungsFit=open&&target.lungs.every(({field:f})=>includes(f));
 return {open,lungs,allLungsFit,marginFits:open&&includes(target.field),
  belowLungsMm:allLungsFit?bottom-lowest:null};
}
