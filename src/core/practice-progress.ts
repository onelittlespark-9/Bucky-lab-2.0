import {RADIOGRAPHIC_POSITIONS} from './radiographic-positions';
export const PRACTICE_KEY='bucky-lab-practice-v1';
export type PracticeProgress={lastProjection:string|null;accepted:Record<string,number>};
export const emptyPractice=():PracticeProgress=>({lastProjection:null,accepted:{}});
const valid=(id:unknown):id is string=>typeof id==='string'&&RADIOGRAPHIC_POSITIONS.some(p=>p.id===id);
export function readPractice():PracticeProgress{
 try{
  const raw=JSON.parse(localStorage.getItem(PRACTICE_KEY)??'null');
  if(!raw||typeof raw!=='object')return emptyPractice();
  const accepted:Record<string,number>={};
  for(const [id,n] of Object.entries(raw.accepted??{}))if(valid(id)&&typeof n==='number'&&Number.isSafeInteger(n)&&n>0)accepted[id]=n;
  return {lastProjection:valid(raw.lastProjection)?raw.lastProjection:null,accepted};
 }catch{return emptyPractice()}
}
export function savePractice(p:PracticeProgress){try{localStorage.setItem(PRACTICE_KEY,JSON.stringify(p));return true}catch{return false}}
export function selectPractice(p:PracticeProgress,id:string):PracticeProgress{return valid(id)?{...p,lastProjection:id}:p}
export function acceptPractice(p:PracticeProgress,id:string):PracticeProgress{return valid(id)?{lastProjection:id,accepted:{...p.accepted,[id]:(p.accepted[id]??0)+1}}:p}
