import {detectorSampleBounds} from './detector-aperture';
import type {Field} from './manual-exposure';
import type {PosedElbow} from './mesh-elbow';
import {receptorPoint} from './room-surface-projection';

export type LowerLegEnds=Record<'knee'|'ankle',Field>;

// These presets use one rigid longitudinal frame. The end bands are
// simulator coverage proxies, not joint segmentation or clinical margins.
export function lowerLegJointBounds(pose:PosedElbow,names:readonly string[],w:number,h:number,sidMm:number,tubeAngleDeg:number):LowerLegEnds|null{
 const [femur,patella,tibia,fibula,talus]=['1360','1390','1397','1427','1448'].map(n=>names.indexOf('ta2-'+n+'.l'));
 if(Math.min(femur,patella,tibia,fibula,talus)<0)return null;
 const scan=new Map([femur,tibia,fibula].map(id=>[id,{low:Infinity,high:-Infinity}]));
 const p=pose.positions;
 for(let t=0;t<pose.layers.length;t++){
  const r=scan.get(pose.layers[t]);if(!r)continue;
  for(let i=t*9+1;i<t*9+9;i+=3){r.low=Math.min(r.low,p[i]);r.high=Math.max(r.high,p[i]);}
 }
 if([...scan.values()].some(({low,high})=>!(low<high)))return null;
 const bins=()=>({x0:Infinity,y0:Infinity,x1:-Infinity,y1:-Infinity,n:0});
 const knee=bins(),ankle=bins();
 const g={sidMm,sourceDistanceMm:sidMm,tubeAngleDeg,detectorWidthMm:w,detectorHeightMm:h,beam:'vertical' as const,field:{x:0,y:0,width:w,height:h}};
 function include(r:ReturnType<typeof bins>,tri:number,low:number,high:number){
  const add=(x:number,y:number,z:number)=>{
   const [rx,ry]=receptorPoint([x,y,z],g);
   const dx=rx+w/2,dy=h/2-ry;
   r.x0=Math.min(r.x0,dx);r.x1=Math.max(r.x1,dx);
   r.y0=Math.min(r.y0,dy);r.y1=Math.max(r.y1,dy);r.n++;
  };
  for(let e=0;e<3;e++){
   const a=tri*9+e*3,b=tri*9+((e+1)%3)*3,ay=p[a+1],by=p[b+1];
   if(ay>=low&&ay<=high)add(p[a],ay,p[a+2]);
   // A band edge can cut a triangle without containing its vertices.
   for(const u of [low,high])if(u>Math.min(ay,by)&&u<Math.max(ay,by)){
    const f=(u-ay)/(by-ay);
    add(p[a]+f*(p[b]-p[a]),u,p[a+2]+f*(p[b+2]-p[a+2]));
   }
  }
 }
 let patellaSeen=false,talusSeen=false;
 for(let t=0;t<pose.layers.length;t++){
  const l=pose.layers[t],r=scan.get(l);
  if(l===femur)include(knee,t,-Infinity,r!.low+25);
  else if(l===patella){patellaSeen=true;include(knee,t,-Infinity,Infinity);}
  else if(l===talus){talusSeen=true;include(ankle,t,-Infinity,Infinity);}
  else if(r){include(knee,t,r.high-25,Infinity);include(ankle,t,-Infinity,r.low+25);}
 }
 if(!patellaSeen||!talusSeen||!knee.n||!ankle.n)return null;
 const rect=({x0,y0,x1,y1}:ReturnType<typeof bins>)=>({x:x0,y:y0,width:x1-x0,height:y1-y0});
 return {knee:rect(knee),ankle:rect(ankle)};
}

export function lowerLegEndCoverage(end:Field,field:Field,w:number,h:number){
 if(end.x<0||end.y<0||end.x+end.width>w||end.y+end.height>h)return 'off-receptor';
 const a=detectorSampleBounds(field,w,h);
 if(a.x1<=a.x0||a.y1<=a.y0||end.x+end.width<=a.x0||end.y+end.height<=a.y0||end.x>=a.x1||end.y>=a.y1)return 'outside-field';
 return end.x>=a.x0&&end.y>=a.y0&&end.x+end.width<=a.x1&&end.y+end.height<=a.y1?'fits':'clipped';
}
