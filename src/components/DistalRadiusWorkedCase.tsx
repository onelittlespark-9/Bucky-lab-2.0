import {useId,useState,type FormEvent} from 'react';
import {DISTAL_RADIUS_COMPARISON,DISTAL_RADIUS_QUESTION} from '../core/distal-radius-worked-case';
import './DistalRadiusWorkedCase.css';

function ComparisonImage({image,showLabels}:{
 image:(typeof DISTAL_RADIUS_COMPARISON)[number];showLabels:boolean;
}){
 const {crop,width,height,cue}=image;
 const [failed,setFailed]=useState(false);
 return <figure className="wrist-worked-figure">
  <h4>{image.title}</h4>
  <div className="wrist-worked-film" style={{aspectRatio:crop.width/crop.height}}>
   {failed?<p role="alert">Image unavailable. The full published image is linked below.</p>:<>
    <img src={image.src} width={width} height={height} alt={image.alt} onError={()=>setFailed(true)}
     style={{width:width/crop.width*100+'%',left:-crop.x/crop.width*100+'%',top:-crop.y/crop.height*100+'%'}}/>
    {showLabels&&<span className="wrist-worked-marker" style={{left:cue.x+'%',top:cue.y+'%'}}><span>{cue.label}</span></span>}
   </>}
  </div>
  <figcaption>{image.author} · <a href={image.sourceUrl} target="_blank" rel="noreferrer">Original image</a> · <a href={image.licenceUrl} target="_blank" rel="noreferrer">{image.licence}</a>. {image.note}</figcaption>
 </figure>;
}

export function DistalRadiusWorkedCase(){
 const id=useId(),[selected,setSelected]=useState(''),[submitted,setSubmitted]=useState(''),[showLabels,setShowLabels]=useState(false);
 const answer=DISTAL_RADIUS_QUESTION.options.find(option=>option.id===submitted);
 function check(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(selected){setSubmitted(selected);setShowLabels(true);}
 }
 function restart(){setSelected('');setSubmitted('');setShowLabels(false);}
 return <section className="wrist-worked-case" aria-labelledby={id+'-heading'}>
  <div className="panel-kicker">WORKED CASE · WRIST TRAUMA</div>
  <h3 id={id+'-heading'}>Distal radius: is the tilt real?</h3>
  <p>Imagine an adult who fell onto an outstretched hand. Trace the distal radius just below the carpal bones in each image. The normal film is from a different patient, not an earlier image of the injury.</p>
  <div className="wrist-worked-comparison">{DISTAL_RADIUS_COMPARISON.map(image=><ComparisonImage key={image.src} image={image} showLabels={showLabels}/>)}</div>
  <form onSubmit={check}>
   <fieldset disabled={!!answer}>
    <legend>{DISTAL_RADIUS_QUESTION.prompt}</legend>
    {DISTAL_RADIUS_QUESTION.options.map(option=><label key={option.id} className="wrist-worked-option">
     <input type="radio" name={id+'-answer'} value={option.id} checked={selected===option.id} onChange={()=>setSelected(option.id)}/>{option.label}
    </label>)}
   </fieldset>
   {answer?<div className="wrist-worked-actions">
    <button type="button" onClick={restart}>Try again</button>
    <button type="button" onClick={()=>setShowLabels(v=>!v)}>{showLabels?'Hide image labels':'Show image labels'}</button>
   </div>:<button type="submit" disabled={!selected}>Check answer</button>}
  </form>
  <div aria-live="polite">{answer&&<div className="wrist-worked-feedback">
   <p><strong>{answer.correct?'Correct.':'Not quite.'}</strong> {answer.feedback}</p>
   <h4>Worked image review</h4>
   <ol>
    <li><strong>Compare the cortex.</strong> In A, trace the smooth outer margin of the distal radius. In B, the circled area shows an interruption of the cortex and angulation of the distal fragment.</li>
    <li><strong>Check the projection.</strong> On a good lateral, the distal radius and ulna are usually close to superimposed. A carpal positioning check is to locate the palmar edge of the pisiform within the middle third of the gap between the palmar outlines of the distal scaphoid and capitate. Forearm rotation can change apparent tilt.</li>
    <li><strong>Use the full series.</strong> Review the PA and lateral together with the clinical history. This cropped teaching image does not establish joint involvement or quantify displacement on its own.</li>
   </ol>
   <p><a href={DISTAL_RADIUS_QUESTION.reference.url} target="_blank" rel="noreferrer">{DISTAL_RADIUS_QUESTION.reference.title}</a></p>
  </div>}</div>
 </section>;
}
