import {useEffect,useRef,useState} from 'react';
import type {loadWristNoiseCase} from '../core/wrist-noise-case';
import './WristNoiseCase.css';

type Pair=Awaited<ReturnType<typeof loadWristNoiseCase>>;
const answers=[
 {label:'Less grain, but the same anatomy is still cut off.',feedback:'More photons reduce random variation. The edge of the exposed field stays in the same place.'},
 {label:'Less grain, and the missing anatomy comes back.',feedback:'More photons reduce random variation, but they cannot reach anatomy outside an unchanged field.'},
 {label:'The image gets darker, but the grain stays the same.',feedback:'Displayed brightness is not a reliable measure of detector exposure. In this pair the change is mainly in the grain.'},
];
function NoiseImage({image}:{image:Pair[number]}){
 const canvas=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const ctx=canvas.current?.getContext('2d');
  if(!ctx)return;
  const data=ctx.createImageData(180,240);
  data.data.set(image.pixels);
  ctx.putImageData(data,0,0);
 },[image]);
 return <figure>
  <canvas ref={canvas} width={180} height={240} role="img"
   aria-label={image.mAs+' mAs: simulated wrist with the same cut-off field'}/>
  <figcaption><strong>{image.mAs} mAs</strong><br/>Modelled noise: {image.noise.toFixed(3)}</figcaption>
 </figure>;
}

export function WristNoiseCase(){
 const [choice,choose]=useState<number|null>(null),[images,reveal]=useState<Pair|null>(null);
 const [busy,setBusy]=useState(false),[failed,setFailed]=useState(false);
 const cache=useRef<Pair|null>(null),first=useRef<HTMLInputElement>(null);
 async function compare(){
  if(cache.current){reveal(cache.current);return;}
  setFailed(false);
  setBusy(true);
  try{
   const {loadWristNoiseCase}=await import('../core/wrist-noise-case');
   cache.current=await loadWristNoiseCase();
   reveal(cache.current);
  }catch{setFailed(true);}finally{setBusy(false);}
 }
 return <section className="wrist-noise-case" aria-labelledby="wrist-noise-title">
  <h3 id="wrist-noise-title">Worked case: Can more mAs fix a clipped wrist?</h3>
  <p>The first PA wrist image looks grainy and the field cuts off part of the anatomy. Keep the pose, collimation, 55 kVp and 110 cm distance fixed. Change only mAs, from 0.15 to 2.4. These settings are for this simulation, not clinical recommendations.</p>
  <fieldset disabled={busy||!!images}>
   <legend>What should change on the second image?</legend>
   {answers.map(({label},i)=><label key={label}>
    <input ref={i===0?first:undefined} type="radio" name="wrist-noise-answer" checked={choice===i} onChange={()=>choose(i)}/>
    {label}
   </label>)}
  </fieldset>
  {!images&&<button type="button" disabled={choice===null||busy} onClick={compare}>
   {failed?'Retry wrist comparison':'Check answer and compare'}
  </button>}
  {busy||failed?<p role="status">{busy?'Calculating the two exposures…':'The wrist source could not load. Try the comparison again.'}</p>:null}
  {images&&choice!==null&&<div data-testid="wrist-noise-result">
   <p role="status"><strong>{choice===0?'Correct. ':'Not quite. '}</strong>{answers[choice].feedback}</p>
   <div className="wrist-noise-images">{images.map(image=><NoiseImage key={image.mAs} image={image}/>)}</div>
   <p>Compare the grain inside the wrist and the straight edge where it is cut off. The second image is smoother, but neither shows anatomy beyond the exposed field.</p>
   <details><summary>How this comparison was made</summary>
    <p>Both images use the same greyscale window. The noise value is the root-mean-square difference from the simulator’s noise-free detector estimate over the same tissue samples. It is in model log-signal units, not a clinical exposure index.</p>
    <p>At fixed kVp and geometry, more mAs also increases radiation output. This is a controlled demonstration, not advice to repeat an exposure or increase dose. <a href="https://assets.publishing.service.gov.uk/media/5a7de2fced915d2acb6eeb9c/National_Protocol_for_Patient_Dose_Measurements_in_Diagnostic_Radiology_for_website.pdf#page=29">UK protocol: image quality and quantum mottle</a> · <a href="/anatomy/radregistry-source/SOURCE.txt">Model credits and licence</a></p>
   </details>
   <button type="button" onClick={()=>{reveal(null);choose(null);requestAnimationFrame(()=>first.current?.focus());}}>Try another answer</button>
  </div>}
 </section>;
}
