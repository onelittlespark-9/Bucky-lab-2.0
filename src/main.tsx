import {initLocale,language,setLanguage} from './i18n/locale';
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
import {SEATED_TILTED_SHOULDER_ID} from './core/seated-tilted-shoulder';
import {SeatedTiltedShoulder} from './components/SeatedTiltedShoulder';
import {ADAPTED_HIP_ID} from './core/adapted-hip';
import {UPRIGHT_AXIAL_ID} from './core/upright-axial-shoulder';
import {UprightAxialShoulderSetup} from './components/UprightAxialShoulderSetup';
import {AXILLARY_SHOULDER_ID} from './core/axillary-shoulder';
import {AxillaryShoulderSetup} from './components/AxillaryShoulderSetup';
import {ADAPTED_SHOULDER_ID} from './core/adapted-shoulder';
import {AdaptedShoulderSetup} from './components/AdaptedShoulderSetup';
import {AdaptedHipSetup} from './components/AdaptedHipSetup';
import {ExamSelection} from './components/ExamSelection';
import {PracticeDashboard} from './components/PracticeDashboard';
import {readPractice,savePractice,selectPractice,acceptPractice,emptyPractice} from './core/practice-progress';
import {ProjectionExposureGuide} from './components/ProjectionExposureGuide';
type View='home'|'xray'|'learning'|'technique';

function App(){
 const [locale,setLocale]=useState(language);
 const [view,setView]=useState<View>('home'),[positionId,setPositionId]=useState<string|null>(null),[release,setRelease]=useState(''),[lessonId,setLessonId]=useState('pneumothorax');
 const [progress,setProgress]=useState(readPractice),[storageAvailable,setStorageAvailable]=useState(true),[learningArea,setLearningArea]=useState<string|undefined>();
 function openLearning(area?:string){setLearningArea(area);setView('learning')}
 useEffect(()=>{setStorageAvailable(savePractice(progress))},[progress]);
 const position=RADIOGRAPHIC_POSITIONS.find(p=>p.id===positionId);
 useEffect(()=>{let active=true;fetch('/release.json',{cache:'no-store'}).then(r=>r.json()).then(v=>{if(active&&typeof v.revision==='string')setRelease(v.revision.slice(0,10))}).catch(()=>{});return()=>{active=false}},[]);
 function openXray(){setPositionId(null);setView('xray')}
 function startExam(id:string){if(id===ADAPTED_HIP_ID||id===ADAPTED_SHOULDER_ID||id===AXILLARY_SHOULDER_ID||id===UPRIGHT_AXIAL_ID||id===SEATED_TILTED_SHOULDER_ID){setPositionId(id);setView('xray');return;}if(!RADIOGRAPHIC_POSITIONS.some(p=>p.id===id))return;setPositionId(id);setProgress(p=>selectPractice(p,id));setView('xray')}
 return <main>
  <header><strong onClick={()=>setView('home')}>Bucky Lab <em>2.0</em></strong>{release&&<small data-testid="release-revision">Build {release}</small>}<nav aria-label="Main navigation"><button aria-current={view==='home'?'page':undefined} onClick={()=>setView('home')}>Dashboard</button><button aria-current={view==='xray'?'page':undefined} onClick={openXray}>Radiography</button><button aria-current={view==='technique'?'page':undefined} onClick={()=>setView('technique')}>Technique</button><button aria-current={view==='learning'?'page':undefined} onClick={()=>openLearning()}>Learning</button></nav><select className="app-language" aria-label="Language" value={locale} onChange={event=>{const next=event.target.value==='pl'?'pl':'en';setLanguage(next);setLocale(next)}}><option value="en">English</option><option value="pl">Polski (beta)</option></select></header>
  {locale==='pl'&&<aside className="locale-notice" lang="pl" data-no-translate>Polska wersja beta. Część materiałów edukacyjnych oraz dokumentów źródłowych pozostaje w języku angielskim. Zasady kliniczne dotyczą Wielkiej Brytanii; symulator służy wyłącznie do nauki.</aside>}
  {view==='home'&&<PracticeDashboard progress={progress} onExam={startExam} onXray={openXray} onTechnique={()=>setView('technique')} onLearn={openLearning} onReset={()=>setProgress(emptyPractice())} storageAvailable={storageAvailable}/>}
  {view==='xray'&&positionId===ADAPTED_HIP_ID&&<AdaptedHipSetup onBack={openXray}/>}
  {view==='xray'&&positionId===ADAPTED_SHOULDER_ID&&<AdaptedShoulderSetup onBack={openXray} onAxillary={()=>startExam(AXILLARY_SHOULDER_ID)}/>}
  {view==='xray'&&positionId===AXILLARY_SHOULDER_ID&&<AxillaryShoulderSetup onBack={openXray} onGarth={()=>startExam(ADAPTED_SHOULDER_ID)}/>}
  {view==='xray'&&positionId===UPRIGHT_AXIAL_ID&&<UprightAxialShoulderSetup onBack={openXray} onGarth={()=>startExam(ADAPTED_SHOULDER_ID)} onSupine={()=>startExam(AXILLARY_SHOULDER_ID)}/>}
  {view==='xray'&&positionId===SEATED_TILTED_SHOULDER_ID&&<SeatedTiltedShoulder onBack={openXray}/>}
  {view==='xray'&&!position&&!positionId&&<ExamSelection onSelect={startExam} accepted={progress.accepted}/>}
  {view==='xray'&&position&&(position.region==='Elbow'?<ElbowMeshLab key={position.id} position={position} onBack={openXray} onAccept={()=>setProgress(p=>acceptPractice(p,position.id))}/>:meshRegion(position.region)?<RegionalMeshLab key={position.id} position={position} onBack={openXray} onAccept={()=>setProgress(p=>acceptPractice(p,position.id))}/>:<section className="sim-workspace"><h1>{position.region} · {position.projection}</h1><p role="status">Registered radiographic anatomy is not available for this examination. No exposure can be generated.</p><button onClick={openXray}>← Change examination</button></section>)}
  {view==='technique'&&<section className="learning-hub technique-workspace"><p className="eyebrow">UK RADIOGRAPHY · TECHNIQUE PRACTICE</p><h1>Technique simulator</h1><p className="page-intro">Practise exposure selection and optimisation for UK radiographic examinations. Teaching estimates are not patient dose measurements or locally authorised exposure protocols.</p><ProjectionExposureGuide onReference={startExam} onPractise={startExam}/></section>}
  {view==='learning'&&<LearningHub key={learningArea??'directory'} initialArea={learningArea} pathology={<PathologyLessonPanel lessonId={lessonId} onLesson={setLessonId} showReferenceImages/>} onXray={openXray} onPractiseProjection={startExam}/>}
 </main>
}
initLocale();
createRoot(document.getElementById('root')!).render(<App/>);
