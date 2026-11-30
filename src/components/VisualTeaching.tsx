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
 {kind==='msp'||kind==='planes'?<>
 <circle cx="160" cy="30" r="18" fill="#40576c"/><path d="M142 50 L115 61 L104 118 L117 122 L129 83 L132 135 L125 180 L149 180 L160 138 L171 180 L195 180 L188 135 L191 83 L203 122 L216 118 L205 61 L178 50 Z" fill="#40576c"/>
 <path d="M160 7 V186" stroke={accent} strokeWidth="3" strokeDasharray="5 3"/>
 <path d="M160 8 L240 28 V170 L160 186 Z" fill="#55c6d8" opacity=".15"/>
 {kind==='planes'&&<><path d="M95 66 L225 66 L225 144 L95 144 Z" fill="#6bbec2" opacity=".2"/><path d="M90 105 L220 105 L242 119 L112 119 Z" fill="#f4ca72" opacity=".35"/></>}
 {kind==='msp'&&<g transform={changed?'translate(0 0) rotate(14 265 100)':''}><rect x="252" y="50" width="21" height="112" fill="#a4d9e8" opacity=".3"/><path d="M235 100 H292" stroke={accent}/></g>}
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
 </g><text x="160" y="190" fontSize="11" textAnchor="middle" fill="#d4e8ef">{kind==='msp'?'MSP: dashed midline · receptor at right':kind==='planes'?'Sagittal, coronal and transverse planes':kind==='elbow'?'Joint geometry, not a positioning photograph':kind==='attenuation'?'Air / soft tissue / bone: transmission':kind==='distance'?(changed?'Longer SID':'Shorter SID'):kind==='noise'?(changed?'Greater relative noise':'Lower relative noise'):'Dashed rectangle = irradiated field'}</text></svg>;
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
export function PathologyComparison({image}:{image:PathologyImage}){
 const c=PATHOLOGY_COMPARISONS[image.lessonId];if(!c)return null;
 const [normal,mechanism,interpretation,id]=c;
 const chest=id==='chest-pa-erect',r=chest?{note:'Normal PA chest',author:'Mikael Häggström',licence:'CC0 1.0',sourceUrl:'https://commons.wikimedia.org/wiki/File:Normal_posteroanterior_(PA)_chest_radiograph_(X-ray).jpg'}:refs[id];
 const src=chest?'/clinical-reference/chest-pa-normal.jpg':'/clinical-reference/'+id+'.jpg';
 return <section className="pathology-comparison visual-teaching-card" aria-label="Normal versus abnormal comparison"><h3>Compare with normal anatomy</h3><div className="visual-teaching-grid"><figure>{r?<><img src={src} alt={r.note}/><figcaption><strong>Reference anatomy</strong><p>{r.note}. Separate patient; projection and acquisition may differ.</p><p>{r.author} · <a href={r.sourceUrl}>{r.licence} / source</a></p></figcaption></>:<div className="normal-reference-note"><h4>Normal anatomical benchmark</h4><p>No suitable matched normal clinical image is bundled yet. Use the anatomical description below rather than an unrelated image.</p></div>}<p>{normal}</p></figure><figure><img src={image.src} alt={image.alt}/><figcaption><strong>Abnormal clinical example</strong><p>{image.caption}</p><p>{image.author} · <a href={image.sourceUrl}>{image.licence} / source</a></p></figcaption></figure></div><h4>Why the appearance changes</h4><p>{mechanism}</p><h4>How to distinguish it in practice</h4><p>{interpretation}</p>{image.lessonId==='bullous-emphysema'&&<div className="visual-teaching-grid">{[false,true].map(damaged=><figure key={String(damaged)}><svg role="img" aria-label={damaged?'Coalescent airspaces and destroyed septa':'Normal alveolar septa'} viewBox="0 0 260 160" style={{width:'100%',background:'#142737'}}><g stroke="#8ed5e2" strokeWidth="3" fill="#1b4351">{damaged?<><path d="M35 60 Q32 12 87 25 Q136 0 163 43 Q223 27 228 81 Q246 136 183 140 Q139 157 112 128 Q52 154 35 106Z"/><path d="M111 128 L99 113 M163 43 L146 57" strokeDasharray="5 5"/></>:Array.from({length:12},(_,i)=><circle key={i} cx={45+(i%4)*55} cy={34+Math.floor(i/4)*44} r="23"/>)}</g><text x="130" y="153" fill="#f4ca72" textAnchor="middle" fontSize="12">{damaged?'Loss of septa → larger airspaces':'Intact alveolar walls'}</text></svg><figcaption>{damaged?'Emphysematous destruction (schematic)':'Normal alveoli (schematic)'}</figcaption></figure>)}</div>}<p className="learning-visual-provenance">Images illustrate separate cases, not matched diagnostic studies. Schematic explanations are conceptual, not clinical measurements.</p></section>;
}
