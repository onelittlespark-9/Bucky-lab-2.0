import {useEffect,useRef} from 'react';
import type {PaChestField} from '../core/pa-chest-field-guide';
import type {paScapularOverlap} from '../core/pa-scapular-overlap';
import {orientRadiograph} from '../core/radiograph-orientation';

type Overlap=NonNullable<ReturnType<typeof paScapularOverlap>>;

export function PaScapularOverlay({data,w,h,flip}:{data:Overlap;w:number;h:number;flip:boolean}){
 const canvas=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const c=canvas.current?.getContext('2d');if(!c)return;
  const pixels=c.createImageData(w,h);
  pixels.data.set(orientRadiograph(data.overlay,w,h,flip));
  c.putImageData(pixels,0,0);
 },[data,w,h,flip]);
 return <canvas ref={canvas} width={w} height={h} data-testid="pa-scapular-overlay" role="img" aria-label="Amber highlights show where the source shoulder blades project over lung within this exposure" style={{position:'absolute',inset:0,width:'100%',height:'100%',pointerEvents:'none',background:'transparent'}}/>;
}

export function PaScapularReview({data,target,w,h,show,onToggle}:{data:Overlap;target:PaChestField;w:number;h:number;show:boolean;onToggle:()=>void}){
 return <section className="pa-chest-field-review" aria-label="PA chest shoulder-blade overlap">
  <strong>Shoulder blades over the lungs</strong>
  <button type="button" aria-pressed={show} onClick={onToggle}>{show?'Hide shoulder-blade overlay':'Highlight shoulder-blade overlap'}</button>
  <p>The PA positioning goal is to project the inner edges of the shoulder blades outside the lung fields. This model cannot roll its shoulders forward independently. A smaller field can hide overlap by cutting off lung; it doesn’t correct the position.</p>
  <ul>{data.sides.map(({name,projected,inField,overlap})=>{
   const f=target.lungs.find(l=>l.side===name)?.field;
   const complete=f&&f.x>=0&&f.y>=0&&f.x+f.width<=w&&f.y+f.height<=h&&projected>0&&inField===projected;
   return <li key={name} data-testid={'pa-scapula-'+name.toLowerCase()}>{name} lung: {complete?(100*overlap/projected).toFixed(1)+'% of its projected area overlaps the shoulder blade.':'not fully captured; no percentage reported.'}</li>;
  })}</ul>
  <small>Amber marks overlap within the exposure. This is model geometry, not a score or a reason on its own to repeat an image. Compare the unmarked image with the clinical reference below.</small>
 </section>;
}
