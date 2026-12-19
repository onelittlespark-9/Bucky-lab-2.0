import type {PosedElbow} from './mesh-elbow';
import type {Field} from './manual-exposure';
import {receptorPoint} from './room-surface-projection';

export type LateralFootEnds=Record<'heel'|'toes',Field>;

// Registered calcaneus and all 14 phalanges, in the same seated pose
// used by acquisition. These bounds do not establish whole-foot coverage.
export function lateralFootBounds(pose:PosedElbow,w:number,h:number,sidCm:number,tubeAngleDeg:number):LateralFootEnds|null{
 const names=pose.footBoneNames;
 if(!names)return null;
 const heelLayer=names.indexOf('ta2-1468.l');
 const toesLayers=new Set(names.flatMap((n,i)=>/^ta2-x-(distal|middle|proximal)-phalanx-of-(great|second|third|fourth|little)-toe[.]l$/.test(n)?[i]:[]));
 if(heelLayer<0||toesLayers.size!==14)return null;
 const sidMm=Math.max(700,sidCm*10);
 const g={sidMm,sourceDistanceMm:sidMm,detectorWidthMm:w,detectorHeightMm:h,tubeAngleDeg,beam:'vertical' as const,field:{x:0,y:0,width:w,height:h}};
 const box=()=>({x0:Infinity,y0:Infinity,x1:-Infinity,y1:-Infinity});
 const heel=box(),toes=box(),seen=new Set<number>(),p=pose.positions;
 for(let i=0;i<pose.layers.length;i++){
  const n=pose.layers[i],b=n===heelLayer?heel:toesLayers.has(n)?toes:null;
  if(!b)continue;
  seen.add(n);
  for(let j=i*9;j<i*9+9;j+=3){
   const [rx,ry]=receptorPoint([p[j],p[j+1],p[j+2]],g),x=w/2+rx,y=h/2-ry;
   b.x0=Math.min(b.x0,x);b.x1=Math.max(b.x1,x);b.y0=Math.min(b.y0,y);b.y1=Math.max(b.y1,y);
  }
 }
 if(seen.size!==15||[heel,toes].some(b=>!(b.x1>b.x0&&b.y1>b.y0)))return null;
 const rect=({x0,y0,x1,y1}:ReturnType<typeof box>):Field=>({x:x0,y:y0,width:x1-x0,height:y1-y0});
 return {heel:rect(heel),toes:rect(toes)};
}
