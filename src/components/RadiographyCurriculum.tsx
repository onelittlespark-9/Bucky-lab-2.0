import {useState} from 'react';
import {PlatecaannPractice} from './PlatecaannPractice';
import {PelvisFramingPractice} from './PelvisFramingPractice';
import {VisualConcepts} from './VisualTeaching';
import {lessons,type Lesson} from '../core/clinical-learning-cases';
type Stage='background'|'example'|'test';
function start(l:Lesson){try{const n=Number(localStorage.getItem('bucky-clinical-next-'+l.id)??0);return Number.isInteger(n)&&n>=0?n%l.cases.length:0;}catch{return 0;}}
function Practice({lesson:l,initialStage='background'}:{lesson:Lesson;initialStage?:Stage}){
 const [stage,S]=useState<Stage>(initialStage),[index,I]=useState(()=>start(l)),[selected,A]=useState<number|null>(null),[checked,C]=useState(false),[attempts,N]=useState(0),[score,Q]=useState(0);
 const [extra,setExtra]=useState(false);
 const c=l.cases[index],next=(index+1)%l.cases.length;
 function advance(){I(next);A(null);C(false);S('test');}
 function check(){if(selected===null||checked)return;C(true);N(v=>v+1);if(selected===c.correct)Q(v=>v+1);try{localStorage.setItem('bucky-clinical-next-'+l.id,String(next));}catch{}}
 return <section className="clinical-practice"><nav className="clinical-stages" aria-label={l.title+' stages'}>{(['background','example','test'] as const).map((s,i)=><button key={s} aria-pressed={stage===s} onClick={()=>S(s)}>{i+1}. {s==='background'?'Background':s==='example'?'Worked example':'Knowledge check'}</button>)}</nav>
 {stage==='background'&&<div data-stage="background"><h3>Background</h3><VisualConcepts area={'clinical-'+l.id}/>{l.background.map(p=><p key={p}>{p}</p>)}<button onClick={()=>S('example')}>Continue to worked example</button></div>}
 {stage==='example'&&<div data-stage="example"><h3>Worked example</h3>{l.id==='review'?<PlatecaannPractice example/>:<><p><strong>Scenario:</strong> {l.example[0]}</p><p><strong>Clinical reasoning:</strong> {l.example[1]}</p></>}<button onClick={()=>S('test')}>Test your knowledge</button></div>}
 {stage==='test'&&l.id==='review'&&<><PlatecaannPractice example={false}/><PelvisFramingPractice/><button type="button" aria-expanded={extra} onClick={()=>setExtra(v=>!v)}>{extra?'Hide':'Show'} additional text scenarios</button></>}
 {stage==='test'&&(l.id!=='review'||extra)&&<div data-stage="test" data-case-id={c.id}><small>Case {index+1} of {l.cases.length} · Session score {score}/{attempts}</small><h3>Clinical scenario</h3><p>{c.scenario}</p><fieldset disabled={checked}><legend>{c.question}</legend>{c.options.map((o,i)=><label className="clinical-answer" key={o}><input type="radio" name={'case-'+l.id} checked={selected===i} onChange={()=>A(i)}/><span>{o}</span></label>)}</fieldset>
 {!checked?<button disabled={selected===null} onClick={check}>Check answer</button>:<div role="status" className="clinical-feedback"><strong>{selected===c.correct?'Correct':'Not quite'}</strong><p>Best answer: {c.options[c.correct]}</p><p>{c.why}</p></div>}
 <button onClick={advance}>{checked?'Next scenario':'Try a different scenario'}</button><small>Fictional teaching cases rotate without repetition until the bank is exhausted. Your next answered-case position is remembered on this device.</small></div>}
 {l.links.length>0&&<div className="clinical-sources"><h4>Further reading and clinical images</h4>{l.links.map(([label,url])=><p key={url}><a href={url} target="_blank" rel="noopener noreferrer">{label}</a></p>)}</div>}</section>;
}
export default function RadiographyCurriculum({imageReviewOnly=false}:{imageReviewOnly?:boolean}){if(imageReviewOnly){const lesson=lessons.find(l=>l.id==='review');return lesson?<article className="learning-detail"><h2>{lesson.title}</h2><Practice lesson={lesson} initialStage="example"/></article>:null;}return <article className="learning-course"><VisualConcepts area="curriculum"/><p>Learn the background, study a worked example, then apply your knowledge to a new clinical scenario. Check your answer and read the reasoning before moving on.</p>{lessons.map(l=><details key={l.id}><summary>{l.title}</summary><Practice lesson={l}/></details>)}</article>;}
