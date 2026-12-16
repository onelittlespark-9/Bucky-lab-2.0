import type {ElbowSettings,PosedElbow} from './mesh-elbow';
import {receptorPoint} from './room-surface-projection';

type Projection=Pick<ElbowSettings,'sidCm'|'tubeAngleDeg'>;
const SIDES=[{name:'Left',lung:'lung_l',scapula:'ta2-1143.l'},{name:'Right',lung:'lung_r',scapula:'ta2-1143.r'}] as const;
function masks(pose:PosedElbow,w:number,h:number,s:Projection){
 const names=pose.chestLayerNames??[];
 const layers=SIDES.flatMap(side=>[names.indexOf(side.lung),names.indexOf(side.scapula)]);
 if(layers.some(l=>l<0))return null;
 const sid=Math.max(700,(s.sidCm??180)*10),p=pose.positions;
 const g={sidMm:sid,sourceDistanceMm:sid,tubeAngleDeg:s.tubeAngleDeg??0,detectorWidthMm:w,detectorHeightMm:h,beam:'horizontal' as const,field:{x:0,y:0,width:w,height:h}};
 const out=layers.map(()=>new Uint8Array(w*h)),found=new Set<number>();
 function point(j:number){const [x,y]=receptorPoint([p[j],p[j+1],p[j+2]],g);return [w/2+x,h/2-y] as const;}
 for(let i=0;i<pose.layers.length;i++){
  const l=layers.indexOf(pose.layers[i]);if(l<0)continue;
  found.add(l);
  const [a,b,c]=[point(i*9),point(i*9+3),point(i*9+6)];
  const ux=b[0]-a[0],uy=b[1]-a[1],vx=c[0]-a[0],vy=c[1]-a[1],d=ux*vy-uy*vx;
  if(Math.abs(d)<1e-8)continue;
  const left=Math.max(0,Math.ceil(Math.min(a[0],b[0],c[0])-.5)),right=Math.min(w-1,Math.floor(Math.max(a[0],b[0],c[0])-.5));
  const top=Math.max(0,Math.ceil(Math.min(a[1],b[1],c[1])-.5)),bottom=Math.min(h-1,Math.floor(Math.max(a[1],b[1],c[1])-.5));
  for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
   const dx=x+.5-a[0],dy=y+.5-a[1],u=(dx*vy-dy*vx)/d,v=(ux*dy-uy*dx)/d;
   if(u>=0&&v>=0&&u+v<=1)out[l][y*w+x]=1;
  }
 }
 return found.size===4?out:null;
}

/** Project only the named source silhouettes. Do not infer visibility or a
 * clinical score from an overlap. Use the exact acquired mask for capture. */
export function paScapularOverlap(pose:PosedElbow,w:number,h:number,s:Projection,captured:Uint8Array){
 if(captured.length!==w*h)return null;
 const shape=masks(pose,w,h,s);if(!shape)return null;
 const overlay=new Uint8ClampedArray(w*h*4);
 const sides=SIDES.map(({name},i)=>{
  const lung=shape[i*2],scapula=shape[i*2+1];
  let projected=0,inField=0,overlap=0;
  for(let p=0;p<lung.length;p++)if(lung[p]){
   projected++;
   if(!captured[p])continue;
   inField++;
   if(scapula[p]){
    overlap++;
    const o=4*p;overlay[o]=255;overlay[o+1]=174;overlay[o+2]=69;overlay[o+3]=139;
   }
  }
  return {name,projected,inField,overlap};
 });
 return {sides,overlay};
}
