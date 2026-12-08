import {clamp,type Field} from './manual-exposure';

function moveAxis(start:number,size:number,limit:number,direction:number,delta:number){
 if(!direction)return [start,size];
 if(!size){
  // On a closed axis, open the blades outwards from the existing cross.
  const span=clamp(Math.round(2*delta*direction),0,limit);
  return [start-span/2,span];
 }
 const fixed=direction<0?start+size:start;
 // Keep the opposite edge fixed. Preserve the existing size and centre
 // limits even if the aperture was deliberately panned off the receptor.
 const available=direction<0?fixed:limit-fixed;
 const span=clamp(size+Math.round(delta*direction),Math.max(0,2*(available-limit)),Math.min(limit,2*available));
 return [direction<0?fixed-span:fixed,span];
}

export function moveCollimationEdges(field:Field,w:number,h:number,edges:{x:number;y:number},dx:number,dy:number):Field{
 const [x,width]=moveAxis(field.x,field.width,w,edges.x,dx);
 const [y,height]=moveAxis(field.y,field.height,h,edges.y,dy);
 return {x,y,width,height};
}
