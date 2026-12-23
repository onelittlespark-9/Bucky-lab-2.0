import {projectionCount,searchable} from '../i18n/locale';
import {useEffect, useRef, useState} from 'react';
import {RADIOGRAPHIC_POSITIONS} from '../core/radiographic-positions';
import {ADAPTED_HIP_ID,ADAPTED_HIP_TITLE} from '../core/adapted-hip';
import {ADAPTED_SHOULDER_ID,ADAPTED_SHOULDER_TITLE} from '../core/adapted-shoulder';
import {AXILLARY_SHOULDER_ID,AXILLARY_SHOULDER_TITLE} from '../core/axillary-shoulder';
import {UPRIGHT_AXIAL_ID,UPRIGHT_AXIAL_TITLE} from '../core/upright-axial-shoulder';
import {SEATED_TILTED_SHOULDER_ID,SEATED_TILTED_SHOULDER_TITLE} from '../core/seated-tilted-shoulder';
import {meshRegion} from '../core/mesh-regions';

const ADAPTED_EXAMS=[
 {id:SEATED_TILTED_SHOULDER_ID,title:SEATED_TILTED_SHOULDER_TITLE,region:'Shoulder',keywords:'adapted backless chair tilt angled panel tube 45 caudal Bucky',summary:'Adjust the beam and receptor tilt independently'},
 {id:ADAPTED_HIP_ID,title:ADAPTED_HIP_TITLE,region:'Hip',keywords:'cross-table Danelius–Miller trolley adapted',summary:'Practise the trolley, tube and upright detector setup'},
 {id:ADAPTED_SHOULDER_ID,title:ADAPTED_SHOULDER_TITLE,region:'Shoulder',keywords:'adapted standing seated backless chair upright 45 caudal Bucky',summary:'Practise standing or seated with the vertical Bucky'},
 {id:AXILLARY_SHOULDER_ID,title:AXILLARY_SHOULDER_TITLE,region:'Shoulder',keywords:'axial axillary Lawrence adapted supine infero superior',summary:'Follow the beam from the axilla toward the head of the table'},
 {id:UPRIGHT_AXIAL_ID,title:UPRIGHT_AXIAL_TITLE,region:'Shoulder',keywords:'axial adapted flexion forward lean standing upright Bucky Vargas Lara',summary:'Align the forward-lean setup and see how the detector gap affects magnification'},
];
const REGION_GROUPS=[{title:'Chest & abdomen',names:['Chest','Abdomen']},{title:'Head & spine',names:['Facial bones','Cervical spine','Thoracic spine','Lumbar spine']},{title:'Upper limb',names:['Shoulder','Humerus','Elbow','Forearm','Wrist','Hand']},{title:'Pelvis & lower limb',names:['Pelvis','Hip','Femur','Knee','Tibia/fibula','Ankle','Foot']}];
export function ExamSelection({onSelect,accepted={}}: {
  onSelect: (id: string) => void; accepted?:Record<string,number>;
}) {
  const [query, setQuery] = useState('');
  const [region, setRegion] = useState<string | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {title.current?.focus(); window.scrollTo(0, 0);}, [region]);
  const searchWords=(text:string)=>text.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu)??[];
  const terms=searchWords(query);
  const matching=RADIOGRAPHIC_POSITIONS.filter(p=>
    searchable(p.region,p.projection).includes(query.trim().toLowerCase()));
  const adapted=ADAPTED_EXAMS.filter(p=>{
    if(region)return p.region===region;
    const words=searchWords(searchable(p.title,p.region,p.summary,p.keywords));
    return terms.every(term=>words.some(word=>word.startsWith(term)));
  });
  const adaptedGroup=adapted.length>0&&<section className="exam-region-group" aria-label="Adapted views"><h2>Adapted views</h2>
   <div className="area-grid">{adapted.map(p=><button className="area-card" key={p.id} onClick={()=>onSelect(p.id)}>
    <span className="panel-kicker">{p.region} · Positioning only</span><strong>{p.title}</strong><span>{p.summary} →</span></button>)}</div>
  </section>;
  const regions = [...new Set(matching.map(p => p.region))];
  return <section className="exam-selection" aria-labelledby="exam-title">
    <p className="eyebrow">RADIOGRAPHY LAB</p>
    <h1 ref={title} id="exam-title" tabIndex={-1}>{region ? `${region} projections` : 'Choose an examination'}</h1>
    <p className="page-intro">Select an anatomical area and projection to open the X-ray workspace.</p>
    <p className="availability-note">Reference adult anatomical teaching models. Patient-specific and sex-specific variants are not currently selectable.</p>
    <div className="exam-filters">{!region && <label>Search examinations
      <input type="search" value={query} placeholder="For example, chest or elbow" onChange={e => setQuery(e.target.value)}/>
    </label>}</div>
    {region ? <>
      <button onClick={() => setRegion(null)}>← All examinations</button>
      {region==='Elbow'&&<p className="availability-note">Articulated left musculoskeletal teaching model (not patient-specific soft tissue).</p>}
      {meshRegion(region)&&<p className="availability-note">Atlas-derived regional anatomy, shared with the simulated exposure. Reference adult male model; joint controls where registered.</p>}
      {region!=='Elbow'&&!meshRegion(region) && <p className="availability-note">Registered radiographic anatomy is unavailable. Exposure is disabled for this anatomical area.</p>}
      <div className="area-grid">{RADIOGRAPHIC_POSITIONS.filter(p => p.region === region).map(p =>
        <button className="area-card" key={p.id} onClick={() => onSelect(p.id)}>
          <span className="panel-kicker">{p.region}</span><strong>{p.projection}</strong>
          <span>Open positioning workspace →</span>{accepted[p.id]>0&&<small className="exam-accepted" aria-hidden="true">{accepted[p.id]} accepted</small>}
        </button>)}</div>
      {adaptedGroup}
    </> : <>
      {[...REGION_GROUPS,{title:'Other examinations',names:regions.filter(n=>!REGION_GROUPS.some(g=>g.names.includes(n)))}].map(group=>{const names=group.names.filter(n=>regions.includes(n));return names.length>0&&<section className="exam-region-group" key={group.title} aria-label={group.title}><h2>{group.title}</h2><div className="area-grid">{names.map(name => {const projections=RADIOGRAPHIC_POSITIONS.filter(p=>p.region===name);const done=projections.filter(p=>accepted[p.id]>0).length;return <button className="area-card" key={name} onClick={() => setRegion(name)}>
        <strong>{name}</strong><span>{projections.map(p=>p.projection).join(' · ')}</span>
        <span className="area-link">{projectionCount(projections.length)} · {done} accepted</span>
        </button>})}</div></section>})}
      {adaptedGroup}
      {regions.length === 0&&!adapted.length && <p role="status">No examinations match “<span data-no-translate>{query}</span>”. Try another anatomical area or projection.</p>}
    </>}
  </section>;
}
