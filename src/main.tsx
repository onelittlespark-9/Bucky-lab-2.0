import {useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import './styles.css';
import './mobile-fixes.css';
import {RegionalMeshLab} from './components/RegionalMeshLab';
import {ElbowMeshLab} from './components/ElbowMeshLab';
import {meshRegion} from './core/mesh-regions';
import {RADIOGRAPHIC_POSITIONS} from './core/radiographic-positions';
import {PathologyLessonPanel} from './components/PathologyLessonPanel';
import {LearningHub} from './components/LearningHub';
import {ExamSelection} from './components/ExamSelection';
import {ProjectionExposureGuide} from './components/ProjectionExposureGuide';
type View='home'|'xray'|'learning'|'technique';

function App(){
 const [view,setView]=useState<View>('home'),[positionId,setPositionId]=useState<string|null>(null),[release,setRelease]=useState(''),[lessonId,setLessonId]=useState('pneumothorax');
 const position=RADIOGRAPHIC_POSITIONS.find(p=>p.id===positionId);
 useEffect(()=>{let active=true;fetch('/release.json',{cache:'no-store'}).then(r=>r.json()).then(v=>{if(active&&typeof v.revision==='string')setRelease(v.revision.slice(0,10))}).catch(()=>{});return()=>{active=false}},[]);
 function openXray(){setPositionId(null);setView('xray')}
 function startExam(id:string){if(!RADIOGRAPHIC_POSITIONS.some(p=>p.id===id))return;setPositionId(id);setView('xray')}
 return <main>
  <header><strong onClick={()=>setView('home')}>Bucky Lab <em>2.0</em></strong>{release&&<small data-testid="release-revision">Build {release}</small>}<nav><button onClick={openXray}>Radiography</button><button onClick={()=>setView('technique')}>Technique</button><button onClick={()=>setView('learning')}>Learning</button></nav></header>
  {view==='home'&&<section className="home"><p className="eyebrow">RADIOGRAPHY LEARNING LAB</p><h1>Learn imaging by doing it.</h1><p>Position anatomical models, set the light field and exposure, create the image, then review anatomy, technique and pathology.</p><div className="cards">
   <article><span className="card-number">01</span><h2>Radiography lab</h2><p>Interactive positioning, collimation, exposure and post-image critique.</p><button onClick={openXray}>Enter X-ray room</button></article>
   <article><span className="card-number">02</span><h2>Anatomy &amp; pathology</h2><p>Label anatomy, identify abnormalities and practise a systematic review.</p><button onClick={()=>setView('learning')}>Open learning hub</button></article>
   <article><span className="card-number">03</span><h2>Technique simulator</h2><p>Choose a projection, adjust exposure for a patient scenario, review the clinical teaching image and practise optimisation.</p><button onClick={()=>setView('technique')}>Open technique simulator</button></article>
  </div></section>}
  {view==='xray'&&!position&&<ExamSelection onSelect={startExam}/>}
  {view==='xray'&&position&&(position.region==='Elbow'?<ElbowMeshLab key={position.id} position={position} onBack={openXray}/>:meshRegion(position.region)?<RegionalMeshLab key={position.id} position={position} onBack={openXray}/>:<section className="sim-workspace"><h1>{position.region} · {position.projection}</h1><p role="status">Registered radiographic anatomy is not available for this examination. No exposure can be generated.</p><button onClick={openXray}>← Change examination</button></section>)}
  {view==='technique'&&<section className="learning-hub technique-workspace"><p className="eyebrow">UK RADIOGRAPHY · TECHNIQUE PRACTICE</p><h1>Technique simulator</h1><p className="page-intro">Practise exposure selection and optimisation for UK radiographic examinations. Teaching estimates are not patient dose measurements or locally authorised exposure protocols.</p><ProjectionExposureGuide onReference={startExam} onPractise={startExam}/></section>}
  {view==='learning'&&<LearningHub pathology={<PathologyLessonPanel lessonId={lessonId} onLesson={setLessonId} showReferenceImages/>} onXray={openXray} onPractiseProjection={startExam}/>}
 </main>
}
createRoot(document.getElementById('root')!).render(<App/>);
