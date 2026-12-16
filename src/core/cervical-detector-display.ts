import type {simulateDetector} from './detector-physics';

const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));

/** Display-only variance control for the thick registered lateral neck.
 * Use measured neighbours with similar expected attenuation; do not
 * paint the expected image into the display or alter recorded counts. */
export function smoothLateralCervicalDisplay(response:ReturnType<typeof simulateDetector>,primaryLine:Float32Array,mask:Uint8Array,w:number,h:number,incidentAfterGrid:number){
 const {primary,scatter,measured,displayLine,expectedLine}=response;
 const out=displayLine.slice();
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=y*w+x,counts=primary[i]+scatter[i];
  if(!mask[i]||primaryLine[i]<.45||counts>=72)continue;
  let total=0,weight=0;
  for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
   const u=x+dx,v=y+dy,k=v*w+u;
   if(u<0||u>=w||v<0||v>=h||!mask[k]||primaryLine[k]<.45)continue;
   const delta=(expectedLine[k]-expectedLine[i])/.30;
   const p=Math.exp(-.36*(dx*dx+dy*dy)-.5*delta*delta);
   total+=p*measured[k];weight+=p;
  }
  const blend=clamp((72-counts)/60,0,.9);
  const averaged=measured[i]+blend*(total/weight-measured[i]);
  out[i]=Math.max(0,-Math.log(clamp(averaged/incidentAfterGrid,1e-6,1)));
 }
 return out;
}
