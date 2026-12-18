import type {PosedElbow} from './mesh-elbow';
import {detectorSampleBounds} from './detector-aperture';
import type {Field,TeachingTarget} from './manual-exposure';
import {receptorPoint} from './room-surface-projection';

const third='ta2-x-third-metatarsal-bone.l';
const shank=new Set(['ta2-1397.l','ta2-1427.l']);
export const FOOT_OBLIQUE_CENTRING='the model’s third metatarsal base';

// The foot source's long axis is receptor Y for this rigid oblique rotation.
// Use a proximal cap as a teaching proxy, not a segmented articular surface.
export function footObliqueTarget(pose:PosedElbow,w:number,h:number,sidCm:number,tubeAngleDeg:number):TeachingTarget|null{
 const names=pose.footBoneNames,thirdLayer=names?.indexOf(third)??-1;
 if(!names||thirdLayer<0)return null;
 const sidMm=Math.max(700,sidCm*10),p=pose.positions;
 const g={sidMm,sourceDistanceMm:sidMm,detectorWidthMm:w,detectorHeightMm:h,tubeAngleDeg,beam:'vertical' as const,field:{x:0,y:0,width:0,height:0}};
 let proximal=Infinity;
 for(let i=0;i<pose.layers.length;i++)if(pose.layers[i]===thirdLayer)
  for(let j=i*9+1;j<i*9+9;j+=3)proximal=Math.min(proximal,p[j]);
 if(!Number.isFinite(proximal))return null;
 let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
 let bx=Infinity,by=Infinity,bx1=-Infinity,by1=-Infinity;
 for(let i=0;i<pose.layers.length;i++){
  const layer=pose.layers[i];
  if(layer>=names.length||shank.has(names[layer]))continue;
  for(let j=i*9;j<i*9+9;j+=3){
   const [u,v]=receptorPoint([p[j],p[j+1],p[j+2]],g),x=w/2+u,y=h/2-v;
   left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y);
   if(layer===thirdLayer&&p[j+1]<=proximal+4){
    bx=Math.min(bx,x);by=Math.min(by,y);bx1=Math.max(bx1,x);by1=Math.max(by1,y);
   }
  }
 }
 if(!Number.isFinite(bx)||!(right>left&&bottom>top))return null;
 return {field:{x:left-8,y:top-8,width:right-left+16,height:bottom-top+16},centering:{x:(bx+bx1)/2,y:(by+by1)/2},footObliqueBones:{x:left,y:top,width:right-left,height:bottom-top},
  basis:'Projected foot bones plus an 8 mm teaching margin, excluding the lower leg. The centring cross estimates the base of the third metatarsal from the posed bone.'};
}

export function footObliqueBeyondReceptor(f:Field,w:number,h:number){
 return f.x<0||f.y<0||f.x+f.width>w||f.y+f.height>h;
}
export function footObliqueCapture(bones:Field,guide:Field,field:Field,w:number,h:number){
 if(footObliqueBeyondReceptor(bones,w,h))return 'off-receptor';
 const area=detectorSampleBounds(field,w,h);
 const fits=(f:Field)=>f.x>=area.x0&&f.y>=area.y0&&f.x+f.width<=area.x1&&f.y+f.height<=area.y1;
 if(!fits(bones))return 'bone-clipped';
 return fits(guide)?'guide-captured':'margin-only';
}
