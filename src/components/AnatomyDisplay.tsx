import type {ReactNode} from 'react';

export const POSITIONING_SKIN_OPACITY=.45;

export function AnatomyDisplay({opacity,onOpacity,children,initiallyOpen=true,sliderLabel='Skin opacity'}:{
 opacity:number;onOpacity:(value:number)=>void;children?:ReactNode;initiallyOpen?:boolean;sliderLabel?:string;
}){
 return <details open={initiallyOpen}><summary>Anatomy display</summary>
  <p className="subtle">Translucent skin shows the model’s bones without hiding the patient outline. Display only; it does not change an exposure.</p>
  <div className="stage-actions" role="group" aria-label="Patient appearance">
   <button type="button" aria-pressed={opacity===POSITIONING_SKIN_OPACITY} onClick={()=>onOpacity(POSITIONING_SKIN_OPACITY)}>Translucent skin</button>
   <button type="button" aria-pressed={opacity===1} onClick={()=>onOpacity(1)}>Show patient surface</button>
   <button type="button" aria-pressed={opacity===0} onClick={()=>onOpacity(0)}>Show internal anatomy</button>
  </div>
  <label>Skin opacity <input aria-label={sliderLabel} type="range" min="0" max="1" step=".05" value={opacity} onChange={e=>onOpacity(+e.target.value)}/><output>{Math.round(opacity*100)}%</output></label>
  {children}
 </details>;
}
