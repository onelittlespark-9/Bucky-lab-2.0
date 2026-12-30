import type {Field} from './manual-exposure';
import {detectorSampleBounds} from './detector-aperture';
export type Correction={kind:'patient'|'field';direction:'left'|'right'|'up'|'down';mm:number};
export function positionCorrection(guide:Field,capture:Field,w:number,h:number,footObliqueBones?:Field){
 // A padded teaching rectangle is not missing bone. Use the same
 // unpadded target and sample convention as the existing foot review.
 const target=footObliqueBones??guide;
 const corrections:Correction[]=[];
 const finite=[target.x,target.y,target.width,target.height,capture.x,capture.y,capture.width,capture.height,w,h].every(Number.isFinite);
 if(!finite||target.width<=0||target.height<=0||w<=0||h<=0)return {valid:false,oversize:false,corrections};
 // Detector coordinates correspond to the tube-eye preview, NOT the
 // clinically oriented radiograph, which may be horizontally reversed.
 const add=(kind:Correction['kind'],direction:Correction['direction'],mm:number)=>{if(mm>(footObliqueBones?0:0.5))corrections.push({kind,direction,mm});};
 const oversizedX=target.width>w,oversizedY=target.height>h;
 if(oversizedX||oversizedY)return {valid:true,oversize:true,corrections};
 add('patient','right',-target.x);
 add('patient','left',target.x+target.width-w);
 add('patient','down',-target.y);
 add('patient','up',target.y+target.height-h);
 // Never prescribe wider collimation to recover an off-receptor target.
 if(corrections.length)return {valid:true,oversize:false,corrections};
 const samples=footObliqueBones?detectorSampleBounds(capture,w,h):undefined;
 const left=samples?.x0??Math.max(0,capture.x),right=samples?.x1??Math.min(w,capture.x+capture.width),
 top=samples?.y0??Math.max(0,capture.y),bottom=samples?.y1??Math.min(h,capture.y+capture.height);
 add('field','left',left-target.x);
 add('field','right',target.x+target.width-right);
 add('field','up',top-target.y);
 add('field','down',target.y+target.height-bottom);
 return {valid:true,oversize:false,corrections};
}
