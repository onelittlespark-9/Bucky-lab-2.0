import messages from './pl.json';
export type Language='en'|'pl';
export function currentLanguage():Language {
 if(typeof window==='undefined')return 'en';
 const language=new URL(window.location.href).searchParams.get('lang');
 if(language==='pl'||language==='en')return language;
 try{return window.localStorage.getItem('bucky-language')==='pl'?'pl':'en'}catch{return 'en'}
}
export let language=currentLanguage();
export function setLanguage(next:Language){
 try{window.localStorage.setItem('bucky-language',next)}catch{}
 language=next;const url=new URL(window.location.href);url.searchParams.set('lang',next);window.history.replaceState(null,'',url.href);initLocale();
}
const catalogue:Record<string,string>=messages;
const cache=new Map<string,string>();
function lookup(s:string):string{
 const key=s.replace(/\s+/g,' ').trim();
 const exact=Object.hasOwn(catalogue,key)?catalogue[key]:undefined;if(exact)return exact;
 // Position Fix readouts retain the actual numeric value and translate only the known suffix.
 const readout=/^(\d+(?:\.\d+)?)(° .+| mm .+)$/.exec(key);
 if(readout){const suffix=readout[2]!.trim();if(Object.hasOwn(catalogue,suffix))return readout[1]+(suffix.startsWith('mm')?' ':'')+catalogue[suffix];}
 if(key.endsWith(' projections')){const region=key.slice(0,-12);if(Object.hasOwn(catalogue,region))return 'Projekcje: '+catalogue[region]}
 if(key.startsWith('Case ')){const match=/^Case (\d+) of (\d+) · Session score (\d+)\/(\d+) \(first attempts\)$/.exec(key);if(match)return `Przypadek ${match[1]} z ${match[2]} · Wynik sesji ${match[3]}/${match[4]} (pierwsze próby)`}
 // Joined region/projection labels retain punctuation and use separately translated terms.
 if(key.includes(' · '))return key.split(' · ').map(lookup).join(' · ');
 return key;
}
export function translate(s:string):string{
 if(language!=='pl'||!s.trim())return s;
 const old=cache.get(s);if(old!==undefined)return old;
 const key=s.replace(/\s+/g,' ').trim(),value=lookup(key);
 if(value===key)return s;
 const output=(s.match(/^\s*/)?.[0]??'')+value+(s.match(/\s*$/)?.[0]??'');
 if(cache.size<10000)cache.set(s,output);return output;
}
export function projectionCount(count:number):string{
 if(language!=='pl')return count+' '+(count===1?'projection':'projections');
 const word=count===1?'projekcja':count%10>=2&&count%10<=4&&!(count%100>=12&&count%100<=14)?'projekcje':'projekcji';
 return count+' '+word;
}
export function searchable(...values:string[]):string{
 return values.flatMap(s=>[s,translate(s)]).join(' ').toLocaleLowerCase(language);
}
const footerOriginal=new WeakMap<Node,string>();
export function initLocale(){
 document.documentElement.lang=language;
 const footer=document.querySelector('.global-source-footer');
 if(footer){
  for(const node of Array.from(footer.childNodes)){
   if(node.nodeType!==Node.TEXT_NODE&&!(node instanceof HTMLElement))continue;
   if(!footerOriginal.has(node))footerOriginal.set(node,node.textContent??'');
   const original=footerOriginal.get(node)??'';
   node.textContent=translate(original);
  }
 }
}
