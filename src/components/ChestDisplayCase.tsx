import {useEffect,useRef,useState} from 'react';
import type {loadChestDisplayCase} from '../core/chest-display-case';
import './WristNoiseCase.css';

type Pair=Awaited<ReturnType<typeof loadChestDisplayCase>>;
const options=[
 {label:'A received more exposure because it looks darker.',feedback:'A darker display is not proof of greater detector exposure. Both views came from the same acquisition.'},
 {label:'B received more exposure because it looks brighter.',feedback:'Brightness is a display setting here. It does not indicate how much radiation reached the detector.'},
 {label:'Neither. They are two displays of the same exposure.',feedback:'Only the greyscale mapping changed. Both views used the same detector samples, including the same recorded noise.'},
];
function Display({pair,index,revealed}:{pair:Pair;index:number;revealed:boolean}){
 const canvas=useRef<HTMLCanvasElement>(null);
 const {width,height,views}=pair;
 useEffect(()=>{
  const ctx=canvas.current?.getContext('2d');
  if(!ctx)return;
  const frame=ctx.createImageData(width,height);
  frame.data.set(views[index]);
  ctx.putImageData(frame,0,0);
 },[height,index,views,width]);
 const caption=index===0?(revealed?'A · Standard display':'Image A'):(revealed?'B · Brighter midtones':'Image B');
 return <figure>
  <canvas ref={canvas} width={width} height={height} role="img" aria-label={caption+', simulated PA chest'}/>
  <figcaption><strong>{caption}</strong></figcaption>
 </figure>;
}

export function ChestDisplayCase(){
 const [choice,choose]=useState<number|null>(null),[pair,show]=useState<Pair|null>(null);
 const [checked,check]=useState(false),[busy,setBusy]=useState(false),[failed,setFailed]=useState(false);
 const cache=useRef<Pair|null>(null),start=useRef<HTMLButtonElement>(null),comparison=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(pair)comparison.current?.focus();},[pair]);
 async function compare(){
  if(cache.current){show(cache.current);return;}
  setFailed(false);
  setBusy(true);
  try{
   const {loadChestDisplayCase}=await import('../core/chest-display-case');
   cache.current=await loadChestDisplayCase();
   show(cache.current);
  }catch{setFailed(true);}finally{setBusy(false);}
 }
 return <section className="wrist-noise-case" aria-labelledby="chest-display-title">
  <h3 id="chest-display-title">Worked case: Can brightness tell you detector exposure?</h3>
  <p>Two simulated PA chest images appear to have different brightness. Compare the lung fields and the area behind the heart before answering.</p>
  {!pair&&<button ref={start} type="button" disabled={busy} onClick={compare}>
   {failed?'Retry chest comparison':'Show chest comparison'}
  </button>}
  {(busy||failed)&&<p role="status">{busy?'Preparing the PA chest images…':'The chest source could not load. Try the comparison again.'}</p>}
  {pair&&<>
   <div className="wrist-noise-images" tabIndex={-1} ref={comparison} role="group" aria-label="Compare the two simulated chest images"><Display pair={pair} index={0} revealed={checked}/><Display pair={pair} index={1} revealed={checked}/></div>
   <fieldset disabled={checked}>
    <legend>Which image came from a higher detector exposure?</legend>
    {options.map(({label},i)=><label key={label}>
     <input type="radio" name="chest-display-answer" checked={choice===i} onChange={()=>choose(i)}/>
     {label}
    </label>)}
   </fieldset>
   {!checked&&<button type="button" disabled={choice===null} onClick={()=>check(true)}>Check chest answer</button>}
   {checked&&choice!==null&&<div data-testid="chest-display-result">
    <p role="status"><strong>{choice===2?'Correct. ':'Not quite. '}</strong>{options[choice].feedback}</p>
    <p><strong>One acquisition, two displays:</strong> both used the same {pair.samples.toLocaleString()} exposed detector samples, with a mean of {pair.meanCounts.toFixed(1)} simulated counts per sample. These are model units, not a clinical exposure index or a patient dose.</p>
    <p>A display adjustment can make detail easier to see, but it cannot add signal to the acquisition. When evaluating a digital radiograph, review its noise and relevant anatomical detail alongside the system’s exposure indicator and local guidance, not its brightness alone. <a href="https://www.aapm.org/pubs/reports/rpt_116execsummary.pdf">AAPM: detector exposure and image display</a></p>
    <button type="button" onClick={()=>{show(null);check(false);choose(null);requestAnimationFrame(()=>start.current?.focus());}}>Try the comparison again</button>
   </div>}
  </>}
 </section>;
}
