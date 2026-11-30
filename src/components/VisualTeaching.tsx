import {useState} from 'react';
import {CONCEPTS,type ConceptKind} from '../core/visual-learning-content';
import {PATHOLOGY_COMPARISONS} from '../core/pathology-comparisons';
import type {PathologyImage} from '../core/pathology-images';
import reviewed from '../core/real-radiograph-manifest.json';
import './LearningVisuals.css';
const stroke='#a4d9e8',accent='#f4ca72';
function Diagram({kind,changed}:{kind:ConceptKind;changed:boolean}){
 return <svg role="img" aria-label={kind+' '+(changed?'comparison':'reference')+' teaching diagram'} viewBox="0 0 320 194" style={{width:'100%',height:'auto',background:'#091725',borderRadius:8}}>
 <g fill="none" stroke={stroke} strokeWidth="2" strokeLinejoin="round">
 {kind==='msp'?<>
 <circle cx="66" cy="29" r="15" fill="#40576c"/><path d="M50 46 L34 60 L27 112 L38 116 L48 78 L49 126 L43 171 H60 L66 131 L72 171 H89 L83 126 L84 78 L94 116 L105 112 L98 60 L82 46Z" fill="#40576c"/>
 <path d="M66 9 V175" stroke={accent} strokeWidth="3" strokeDasharray="5 3"/><text x="65" y="188" fill={accent} stroke="none" fontSize="12" textAnchor="middle">MSP</text>
 <text x="194" y="17" fill="#d4e8ef" stroke="none" fontSize="11" textAnchor="middle">View from above</text>
 <path d="M116 162 H283" stroke="#dce9ed" strokeWidth="8"/><text x="200" y="178" fill="#d4e8ef" stroke="none" textAnchor="middle" fontSize="11">Image receptor</text>
 <g transform={changed?'rotate(20 200 93)':''}><ellipse cx="200" cy="93" rx="64" ry="39" fill="#40576c"/><path d="M200 47 V139" stroke={accent} strokeWidth="3" strokeDasharray="5 3"/><circle cx="181" cy="122" r="4" fill="#e1e6e8"/><circle cx="219" cy="122" r="4" fill="#e1e6e8"/><circle cx="200" cy="67" r="5" fill="#e1e6e8"/></g>
 <path d="M200 26 V152" stroke="#6de2ff" strokeDasharray="4 4"/><text x="229" y="37" fill="#6de2ff" stroke="none" fontSize="10">CR</text>
 <text x="200" y="190" fontSize="10" fill={accent} stroke="none" textAnchor="middle">{changed?'Rotated: MSP not perpendicular':'Square: MSP perpendicular'}</text>
 </>:kind==='planes'?<>
 <circle cx="160" cy="30" r="18" fill="#40576c"/><path d="M142 50 L115 61 L104 118 L117 122 L129 83 L132 135 L125 180 L149 180 L160 138 L171 180 L195 180 L188 135 L191 83 L203 122 L216 118 L205 61 L178 50 Z" fill="#40576c"/>
 <path d="M160 7 V186" stroke={accent} strokeWidth="3" strokeDasharray="5 3"/>
 <path d="M160 8 L240 28 V170 L160 186 Z" fill="#55c6d8" opacity=".15"/>
 <path d="M95 66 L225 66 L225 144 L95 144 Z" fill="#6bbec2" opacity=".2"/><path d="M90 105 L220 105 L242 119 L112 119 Z" fill="#f4ca72" opacity=".35"/>
 <g fill="#d4e8ef" stroke="none" fontSize="11"><text x="164" y="15">Sagittal</text><text x="10" y="65">Coronal</text><text x="9" y="117">Transverse</text></g>
 </>:kind==='elbow'?<>
 <path d={changed?'M40 76 H151 Q174 76 174 98 L174 165 H145 V104 H40 Z':'M35 80 H144 Q158 77 166 80 H285 V106 H166 Q158 110 144 106 H35 Z'} fill="#97acbc"/>
 <path d={changed?'M40 67 H151 M187 108 V165':'M35 68 H143 M169 118 H285'} stroke="#97acbc" strokeWidth="8"/>
 <circle cx="158" cy="93" r="12" stroke={accent}/><path d="M158 30 V74" stroke={accent} strokeDasharray="4 4"/>
 </>:kind==='attenuation'?<>
 <path d="M28 40 L28 154 M288 35 V160" strokeWidth="5"/>
 <rect x="103" y="42" width={changed?109:68} height="32" fill="#77909b"/><rect x="103" y="82" width={changed?109:68} height="32" fill="#b1bdc6"/><rect x="103" y="122" width={changed?109:68} height="32" fill="#e1e6e8"/>
 {[58,98,138].map((y,i)=><g key={y}><path d={'M32 '+y+' H103'} stroke={accent}/><path d={'M'+(changed?212:171)+' '+y+' H288'} stroke={accent} opacity={[.8,.5,.22][i]/(changed?1.7:1)} strokeWidth={3-i}/></g>)}
 </>:kind==='distance'?<>
 <circle cx="30" cy="97" r="5" fill={accent}/><rect x={changed?267:160} y="29" width="10" height="136" fill="#61758b"/>
 <path d={'M30 97 L'+(changed?267:160)+' 29 M30 97 L'+(changed?267:160)+' 165 M30 97 H'+(changed?267:160)} stroke={accent}/><ellipse cx="115" cy="97" rx="17" ry="30" fill="#627c8f"/>
 </>:kind==='noise'?<>
 <rect x="55" y="30" width="210" height="134" fill="#788999"/>
 {Array.from({length:changed?90:22},(_,i)=><circle key={i} cx={61+(i*47)%199} cy={36+(i*31)%122} r={changed?2.7:1.8} fill={i%2?'#cdd4db':'#233647'} stroke="none" opacity={changed?.85:.35}/>)}
 <path d="M85 107 Q150 62 232 107" stroke="#dce8e9" strokeWidth="6" opacity=".6"/>
 </>:<>
 <path d="M103 25 Q66 39 69 103 Q72 157 127 158 L149 94 L171 158 Q227 157 248 104 Q251 39 215 25 Z" fill="#465b70"/>
 <rect x="56" y={changed?55:15} width="208" height={changed?100:155} stroke={accent} strokeDasharray="6 4" strokeWidth="3"/>
 </>}
 </g><text x="160" y="190" fontSize="11" textAnchor="middle" fill="#d4e8ef">{kind==='msp'?'':kind==='planes'?'Sagittal, coronal and transverse planes':kind==='elbow'?'Joint geometry, not a positioning photograph':kind==='attenuation'?'Air / soft tissue / bone: transmission':kind==='distance'?(changed?'Longer SID':'Shorter SID'):kind==='noise'?(changed?'Greater relative noise':'Lower relative noise'):'Dashed rectangle = irradiated field'}</text></svg>;
}
export function VisualConcepts({area}:{area:string}){
 const items=CONCEPTS[area];if(!items)return null;
 return <section className="visual-teaching" aria-label="Understand through visual examples"><h2>Understand the principles</h2>{items.map(([title,definition,why,example,kind])=><ConceptCard key={title} title={title} definition={definition} why={why} example={example} kind={kind}/>)}</section>;
}
function ConceptCard({title,definition,why,example,kind}:{title:string;definition:string;why:string;example:string;kind:ConceptKind}){
 const [changed,setChanged]=useState(false);
 return <article className="visual-teaching-card"><h3>{title}</h3><div className="visual-teaching-grid"><figure><Diagram kind={kind} changed={changed}/><button type="button" aria-pressed={changed} onClick={()=>setChanged(v=>!v)}>{changed?'Show reference':'Show comparison'}</button><figcaption>Original teaching schematic, not to scale. {changed?'Comparison state.':'Reference state.'}</figcaption></figure><div><h4>What it means</h4><p>{definition}</p><h4>Why it matters</h4><p>{why}</p><h4>Clinical example</h4><p>{example}</p></div></div></article>;
}
const refs=reviewed as Record<string,{note:string;sourceUrl:string;author:string;licence:string}>;
function NormalStructure({id}:{id:string}){
 const abdomen=['small-bowel-obstruction','sigmoid-volvulus','pneumoperitoneum'].includes(id),brain=id==='intracranial-haemorrhage',shoulder=id==='shoulder-dislocation',clavicle=id==='clavicle-fracture',hip=id==='hip-fracture',spine=id==='scoliosis',rickets=id==='rickets';
 return <svg role="img" aria-label="Conceptual normal anatomical structure, not a clinical image" viewBox="0 0 300 205" style={{width:'100%',background:'#071522',borderRadius:8}}>
 <g fill="none" stroke="#c6d9e1" strokeWidth="3" strokeLinejoin="round">
 {abdomen?<><path d="M48 38 Q150 5 252 38" stroke="#9dd9e4"/><path d="M65 44 Q108 40 140 65 L133 83 L71 76 Z" fill="#536b7d"/><path d="M63 85 V160 Q63 179 88 179 H223 Q242 179 242 155 V82 Q242 67 221 67 H158" stroke="#8bc7d5" strokeWidth="17"/><path d="M102 100 Q180 72 204 100 Q220 123 113 122 Q78 145 158 146 Q208 147 186 163" stroke="#c6d9e1" strokeWidth="12"/><path d="M145 26 V46" stroke="#f4ca72"/></>:brain?<><ellipse cx="150" cy="98" rx="100" ry="80"/><ellipse cx="150" cy="98" rx="88" ry="68" fill="#657786"/><path d="M150 31 V165 M144 70 L119 83 L138 107 L147 98 M156 70 L181 83 L162 107 L153 98" stroke="#183344" strokeWidth="9"/><path d="M43 98 H56" stroke="#f4ca72"/></>:shoulder?<><path d="M80 33 L142 76 L143 116 L88 170 L76 103Z" fill="#8196a5"/><path d="M151 81 Q190 50 217 92 L205 128 L218 181 H184 L178 132 Q143 119 151 81Z" fill="#bac9cf"/><path d="M147 77 V117" stroke="#f4ca72" strokeWidth="2"/></>:clavicle?<><path d="M34 111 Q91 59 147 92 Q207 134 266 83" stroke="#b7cbd6" strokeWidth="19"/><path d="M34 111 Q91 59 147 92 Q207 134 266 83" stroke="#748c9e" strokeWidth="6"/></>:hip?<><path d="M70 28 Q115 23 147 72 L119 115 L82 110 L50 65Z" fill="#849aa8"/><circle cx="139" cy="94" r="27" fill="#c2cfd5"/><path d="M159 108 L207 135 L216 184 H190 L179 147 L146 124" fill="#c2cfd5"/><path d="M153 117 L184 137" stroke="#f4ca72"/></>:spine?<>{Array.from({length:8},(_,i)=><rect key={i} x="128" y={18+i*21} width="44" height="16" rx="4" fill="#8da4b2"/>)}<path d="M150 11 V187" stroke="#f4ca72" strokeDasharray="4 4"/></>:<><path d="M115 19 L114 69 Q82 87 102 108 Q128 124 150 111 Q172 124 198 108 Q218 87 186 69 L185 19 Z" fill="#8da4b2"/><path d="M117 144 Q150 132 183 144 L185 188 H115 Z" fill="#8da4b2"/><path d={rickets?'M104 104 Q150 121 196 104':'M109 126 H191'} stroke="#f4ca72" strokeWidth="4"/>{rickets&&<path d="M107 111 Q150 128 193 111" stroke="#accbd7" strokeDasharray="4 3"/>}</>}
 </g><text x="150" y="199" fill="#f4ca72" textAnchor="middle" fontSize="11">{abdomen?'Gas normally within bowel lumen':brain?'Symmetric spaces / grey–white matter':shoulder?'Congruent glenohumeral articulation':clavicle?'Continuous clavicular cortex':hip?'Continuous femoral neck':spine?'Frontal vertebral alignment':rickets?'Growth plate and metaphysis':'Intact cortex and joint relationship'}</text></svg>;
}
export function PathologyComparison({image}:{image:PathologyImage}){
 const c=PATHOLOGY_COMPARISONS[image.lessonId];if(!c)return null;
 const [normal,mechanism,interpretation,id]=c;
 const chest=id==='chest-pa-erect',r=chest?{note:'Normal PA chest',author:'Mikael Häggström',licence:'CC0 1.0',sourceUrl:'https://commons.wikimedia.org/wiki/File:Normal_posteroanterior_(PA)_chest_radiograph_(X-ray).jpg'}:refs[id];
 const src=chest?'/clinical-reference/chest-pa-normal.jpg':'/clinical-reference/'+id+'.jpg';
 return <section className="pathology-comparison visual-teaching-card" aria-label="Normal versus abnormal comparison"><h3>Compare with normal anatomy</h3><div className="visual-teaching-grid"><figure>{r?<><img src={src} alt={r.note}/><figcaption><strong>Reference anatomy</strong><p>{r.note}. Separate patient; projection and acquisition may differ.</p><p>{r.author} · <a href={r.sourceUrl}>{r.licence} / source</a></p></figcaption></>:<><NormalStructure id={image.lessonId}/><figcaption><strong>Normal anatomy schematic</strong><p>Conceptual diagram, not a clinical radiograph. A matching normal clinical image has not yet been sourced.</p></figcaption></>}<p>{normal}</p></figure><figure><img src={image.src} alt={image.alt}/><figcaption><strong>Abnormal clinical example</strong><p>{image.caption}</p><p>{image.author} · <a href={image.sourceUrl}>{image.licence} / source</a></p></figcaption></figure></div><h4>Why the appearance changes</h4><p>{mechanism}</p><h4>How to distinguish it in practice</h4><p>{interpretation}</p>{image.lessonId==='bullous-emphysema'&&<div className="visual-teaching-grid">{[false,true].map(damaged=><figure key={String(damaged)}><svg role="img" aria-label={damaged?'Coalescent airspaces and destroyed septa':'Normal alveolar septa'} viewBox="0 0 260 160" style={{width:'100%',background:'#142737'}}><g stroke="#8ed5e2" strokeWidth="3" fill="#1b4351">{damaged?<><path d="M35 60 Q32 12 87 25 Q136 0 163 43 Q223 27 228 81 Q246 136 183 140 Q139 157 112 128 Q52 154 35 106Z"/><path d="M111 128 L99 113 M163 43 L146 57" strokeDasharray="5 5"/></>:Array.from({length:12},(_,i)=><circle key={i} cx={45+(i%4)*55} cy={34+Math.floor(i/4)*44} r="23"/>)}</g><text x="130" y="153" fill="#f4ca72" textAnchor="middle" fontSize="12">{damaged?'Loss of septa → larger airspaces':'Intact alveolar walls'}</text></svg><figcaption>{damaged?'Emphysematous destruction (schematic)':'Normal alveoli (schematic)'}</figcaption></figure>)}</div>}<p className="learning-visual-provenance">Images illustrate separate cases, not matched diagnostic studies. Schematic explanations are conceptual, not clinical measurements.</p></section>;
}
