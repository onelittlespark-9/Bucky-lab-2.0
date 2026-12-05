import {useEffect, useRef, useState} from 'react';
import {RADIOGRAPHIC_POSITIONS} from '../core/radiographic-positions';
import {ADAPTED_HIP_ID,ADAPTED_HIP_TITLE} from '../core/adapted-hip';
import {meshRegion} from '../core/mesh-regions';

const REGION_GROUPS=[{title:'Chest & abdomen',names:['Chest','Abdomen']},{title:'Head & spine',names:['Facial bones','Cervical spine','Thoracic spine','Lumbar spine']},{title:'Upper limb',names:['Shoulder','Humerus','Elbow','Forearm','Wrist','Hand']},{title:'Pelvis & lower limb',names:['Pelvis','Hip','Femur','Knee','Tibia/fibula','Ankle','Foot']}];
export function ExamSelection({onSelect,accepted={}}: {
  onSelect: (id: string) => void; accepted?:Record<string,number>;
}) {
  const [query, setQuery] = useState('');
  const [region, setRegion] = useState<string | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {title.current?.focus(); window.scrollTo(0, 0);}, [region]);
  const searchWords=(text:string)=>text.toLowerCase().match(/[a-z0-9]+/g)??[];
  const terms=searchWords(query),adaptedWords=searchWords(`${ADAPTED_HIP_TITLE} cross-table Danelius–Miller trolley adapted`);
  const matching=RADIOGRAPHIC_POSITIONS.filter(p=>
    `${p.region} ${p.projection}`.toLowerCase().includes(query.trim().toLowerCase()));
  const adapted=terms.every(term=>adaptedWords.some(word=>word.startsWith(term)));
  const adaptedCard=<div className="area-grid"><button className="area-card" onClick={()=>onSelect(ADAPTED_HIP_ID)}><span className="panel-kicker">Hip · Positioning only</span><strong>{ADAPTED_HIP_TITLE}</strong><span>Practise the trolley, tube and upright detector setup →</span></button></div>;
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
      {region==='Hip'&&<section className="exam-region-group" aria-label="Adapted views"><h2>Adapted views</h2>{adaptedCard}</section>}
    </> : <>
      {[...REGION_GROUPS,{title:'Other examinations',names:regions.filter(n=>!REGION_GROUPS.some(g=>g.names.includes(n)))}].map(group=>{const names=group.names.filter(n=>regions.includes(n));return names.length>0&&<section className="exam-region-group" key={group.title} aria-label={group.title}><h2>{group.title}</h2><div className="area-grid">{names.map(name => {const projections=RADIOGRAPHIC_POSITIONS.filter(p=>p.region===name);const done=projections.filter(p=>accepted[p.id]>0).length;return <button className="area-card" key={name} onClick={() => setRegion(name)}>
        <strong>{name}</strong><span>{projections.map(p=>p.projection).join(' · ')}</span>
        <span className="area-link">{projections.length} projections · {done} accepted</span>
        </button>})}</div></section>})}
      {adapted&&<section className="exam-region-group" aria-label="Adapted views"><h2>Adapted views</h2>{adaptedCard}</section>}
      {regions.length === 0&&!adapted && <p role="status">No examinations match “{query}”. Try another anatomical area or projection.</p>}
    </>}
  </section>;
}
