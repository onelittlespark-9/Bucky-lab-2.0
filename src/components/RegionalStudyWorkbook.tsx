import {useState} from 'react';
import {EXPOSURE_REFERENCE_LIBRARY} from '../core/exposure-reference-library';
import {REGIONAL_STUDY} from '../core/regional-study';
export function RegionalStudyWorkbook(){
 const [id,setId]=useState('chest-pa-erect');
 const entry=EXPOSURE_REFERENCE_LIBRARY.find(e=>e.id===id)!;
 const study=REGIONAL_STUDY[entry.region];
 return <details className="curriculum-sources regional-workbook"><summary>Regional study workbook · all 38 projections</summary><label>Study projection<select aria-label="Workbook projection" value={id} onChange={e=>setId(e.target.value)}>{EXPOSURE_REFERENCE_LIBRARY.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select></label><h3>{entry.title}</h3>
 <h4>Positioning and image acceptance</h4><p>{entry.centringPoint}</p><p>{entry.areaOfInterest}</p><ul>{entry.positioning.map(v=><li key={v}>{v}</li>)}</ul><ul>{[...entry.rotationChecks,...entry.qualityChecks].map((v,i)=><li key={i}>{v}</li>)}</ul>
 <h4>Exposure reasoning</h4><p>Simulator starting values: {entry.exposure.kVp} kVp, {entry.exposure.mAs} mAs, {entry.exposure.sidCm} cm SID, grid {entry.exposure.grid?'on':'off'}. Explain adjustment for thickness, scatter, motion, receptor exposure and local protocol. These values are not a clinical prescription.</p>
 {study&&<><h4>Regional anatomy and systematic search</h4><p>{study.anatomy}</p><h4>Pathology recognition and differential</h4><p>{study.pathology}</p><h4>Safe adaptation</h4><p>{study.adaptation}</p><h4>Interpretive pitfall</h4><p>{study.pitfall}</p><h4>Independent clinical reasoning exercise</h4><p>{study.task}</p></>}
 <p className="curriculum-note">Projection guidance is existing teaching material; verify centring and technique with UK local protocols and current Clark’s. Do not treat the simulator as a validated diagnostic system.</p></details>
}
