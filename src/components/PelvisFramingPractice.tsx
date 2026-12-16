import {useEffect,useId,useRef,useState} from 'react';
import './PelvisFramingPractice.css';

const source='https://commons.wikimedia.org/wiki/File:Normal-pelvis-001.jpg';
const study='https://pmc.ncbi.nlm.nih.gov/articles/PMC2504653/';
const answers=[
 'Rotate the patient based on the display centre alone.',
 'Check paired anatomy for rotation; moving the display guide cannot change the acquired projection.',
 'Accept the positioning if the guide passes through the pubic symphysis.',
];
const centrePositions=[328,388] as const;

export function PelvisFramingPractice(){
 const id=useId(),feedback=useRef<HTMLHeadingElement>(null);
 const [choice,setChoice]=useState<number|null>(null),[submitted,setSubmitted]=useState(false);
 const [shift,setShift]=useState(true),[description,setDescription]=useState(false);
 const [imageState,setImageState]=useState<'loading'|'ready'|'error'>('loading');
 const [retry,setRetry]=useState(0);
 useEffect(()=>{if(submitted)feedback.current?.focus();},[submitted]);
 return <details className="pelvis-framing" data-pelvis-framing>
  <summary>AP pelvis mini-case: framing or rotation?</summary>
  <p>The vertical guide is off to one side of the pubic symphysis. It was added after acquisition. Does that alone tell you the pelvis was rotated?</p>
  <div className="pelvis-framing-layout">
   <figure>
    <div className="pelvis-framing-image">
     {imageState!=='error'&&<img key={retry} width="656" height="499" src="/clinical-reference/pelvis-ap.jpg"
      alt="Acquired AP pelvis radiograph, including the pubic symphysis and both obturator foramina"
      onLoad={e=>setImageState(e.currentTarget.naturalWidth===656&&e.currentTarget.naturalHeight===499?'ready':'error')}
      onError={()=>setImageState('error')}/>}
     {imageState==='ready'&&<svg viewBox="0 0 656 499" aria-hidden="true">
      <line data-display-guide x1={submitted&&!shift?centrePositions[0]:centrePositions[1]}
       x2={submitted&&!shift?centrePositions[0]:centrePositions[1]} y1="15" y2="480"
       stroke="#ffc766" strokeWidth="2" strokeDasharray="6 5" vectorEffect="non-scaling-stroke"/>
      {submitted&&<g data-pelvis-landmarks stroke="#8ff2ff" strokeWidth="2" fill="none">
       <circle cx="263" cy="341" r="13"/><circle cx="382" cy="334" r="13"/>
       <path d="M320 313h16M328 305v16"/>
      </g>}
     </svg>}
    </div>
    {submitted&&imageState==='ready'&&<label className="pelvis-guide-label"><input type="checkbox" checked={shift} onChange={e=>setShift(e.target.checked)}/> Offset the display guide</label>}
    {imageState==='error'&&<p role="status">The image could not load. Use the description or <button type="button" onClick={()=>{setImageState('loading');setRetry(r=>r+1);}}>Retry image</button>.</p>}
    <figcaption>Acquired AP pelvis. Amber: teaching guide, not an exposure marker.
     {' '}<a href={source} target="_blank" rel="noreferrer">Original by RadsWiki</a> · <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noreferrer">CC BY-SA 3.0</a>.</figcaption>
    <button type="button" aria-expanded={description} onClick={()=>setDescription(d=>!d)}>{description?'Hide':'Read'} pelvis image description</button>
    {description&&<p>The guide runs to the right of the pubic symphysis on screen. The two dark openings below the hip sockets are both visible and do not look identical in outline.</p>}
   </figure>
   <div>
    <fieldset disabled={submitted}><legend>What is the best next judgement?</legend>
     {answers.map((a,i)=><label key={a} className="clinical-answer"><input type="radio" name={id} checked={choice===i} onChange={()=>setChoice(i)}/><span>{a}</span></label>)}
    </fieldset>
    {!submitted&&<button type="button" disabled={choice===null||(imageState!=='ready'&&!description)} onClick={()=>setSubmitted(true)}>Check pelvis judgement</button>}
    {submitted&&<div className="clinical-feedback" data-pelvis-feedback>
     <h4 ref={feedback} tabIndex={-1}>{choice===1?'Correct: framing is not rotation':'Not quite: framing is not rotation'}</h4>
     <p>Use the switch below the image to move only the amber display guide. The cyan markers stay on the same anatomy: the two obturator foramina and the upper pubic symphysis. A centred guide cannot correct rotation already recorded in the exposure.</p>
     <p>To assess possible pelvic rotation, compare the shape and width of the foramina and iliac wings. Where visible, also compare the sacrococcygeal joint with the pubic symphysis. These are clues, not a rotation angle: anatomy and projection can also affect how they appear.</p>
     <p><a href={study} target="_blank" rel="noreferrer">Study using paired foraminal widths to assess rotation</a></p>
    </div>}
   </div>
  </div>
 </details>;
}
