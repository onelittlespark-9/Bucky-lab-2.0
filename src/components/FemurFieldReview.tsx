import {useEffect,useRef} from 'react';
import {femurFieldLabel,type FemurField} from '../core/femur-fields';

export type FemurImages=Partial<Record<FemurField,Uint8ClampedArray>>;
const parts=['proximal','distal'] as const;
export function FemurFieldReview({images,w,h,onClear}:{images:FemurImages;w:number;h:number;onClear:()=>void}){
 const hasBoth=!!(images.proximal&&images.distal);
 if(!images.proximal&&!images.distal)return null;
 return <details open className="manual-acquisition" data-testid="femur-saved-fields">
  <summary>Compare saved femur images</summary>
  <p role="status">{hasBoth?'Both fields saved. Compare the overlap and check each joint end. No practice credit or diagnostic sign-off is recorded.':'One field saved. A single view does not cover the full femur.'}</p>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(125px,1fr))',gap:12}}>
   {parts.map(part=><figure key={part} style={{margin:0}}>
    <figcaption>{femurFieldLabel[part]}</figcaption>
    {images[part]?<FieldImage pixels={images[part]} part={part} w={w} h={h}/>:<p>Not yet saved.</p>}
   </figure>)}
  </div>
  <button type="button" onClick={onClear}>Clear saved fields</button>
 </details>;
}
function FieldImage({pixels,part,w,h}:{pixels:Uint8ClampedArray;part:FemurField;w:number;h:number}){
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{const c=ref.current?.getContext('2d');if(!c)return;const im=c.createImageData(w,h);im.data.set(pixels);c.putImageData(im,0,0);},[pixels,w,h]);
 return <canvas ref={ref} width={w} height={h} style={{width:'100%',maxWidth:245}} aria-label={'Saved '+femurFieldLabel[part]+' radiograph'}/>;
}
