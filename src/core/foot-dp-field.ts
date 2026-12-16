import type {PosedElbow} from './mesh-elbow';
import type {TeachingTarget} from './manual-exposure';
import {receptorPoint} from './room-surface-projection';

const shank=new Set(['ta2-1397.l','ta2-1427.l']);
const thirdMetatarsal='ta2-x-third-metatarsal-bone.l';

/** DP foot coverage uses the shared posed foot bones, not the full lower
 * leg. The proximal end of the third metatarsal is an atlas teaching proxy. */
export function footDpTarget(pose:PosedElbow,w:number,h:number,sidCm:number,tubeAngleDeg:number):TeachingTarget|null{
 const names=pose.footBoneNames,base=names?.indexOf(thirdMetatarsal)??-1;
 if(!names||base<0)return null;
 const sidMm=Math.max(700,sidCm*10),p=pose.positions;
 const g={sidMm,sourceDistanceMm:sidMm,detectorWidthMm:w,detectorHeightMm:h,tubeAngleDeg,beam:'vertical' as const,field:{x:0,y:0,width:0,height:0}};
 let minBaseY=Infinity;
 for(let i=0;i<pose.layers.length;i++)if(pose.layers[i]===base)
  for(let j=i*9+1;j<i*9+9;j+=3)minBaseY=Math.min(minBaseY,p[j]);
 if(!Number.isFinite(minBaseY))return null;
 let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity,n=0,sx=0,sy=0,sz=0;
 for(let i=0;i<pose.layers.length;i++){
  const layer=pose.layers[i];
  if(layer>=names.length||shank.has(names[layer]))continue;
  for(let j=i*9;j<i*9+9;j+=3){
   const [u,v]=receptorPoint([p[j],p[j+1],p[j+2]],g),x=w/2+u,y=h/2-v;
   x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);
   // DP translation and axial rotation leave the long foot axis along Y.
   if(layer===base&&p[j+1]<=minBaseY+4){n++;sx+=p[j];sy+=p[j+1];sz+=p[j+2];}
  }
 }
 if(!n||!(x1>x0&&y1>y0))return null;
 const [cx,cy]=receptorPoint([sx/n,sy/n,sz/n],g);
 return {field:{x:x0-8,y:y0-8,width:x1-x0+16,height:y1-y0+16},centering:{x:w/2+cx,y:h/2-cy},
  basis:'Projected foot bones plus an 8 mm teaching margin. The centring cross estimates the base of the third metatarsal from the registered bone.'};
}
