
export const FACIAL_RECEPTOR_CLEARANCE_MM=.25;
export type FacialContact={noseMm:number|null;chinMm:number|null};
type ContactBands={nose:Uint32Array;chin:Uint32Array};
const bands=new WeakMap<Float32Array,ContactBands>();

/** Neutral synthetic-envelope patches, identified on a source sagittal
 * profile. These are model samples, not segmented clinical landmarks. */
export function measureFacialContact(source:Float32Array,layerIds:Uint16Array,skinLayer:number,posed:Float32Array,w:number,h:number):FacialContact{
 let samples=bands.get(source);
 if(!samples){
  const nose:number[]=[],chin:number[]=[];
  for(let t=0;t<layerIds.length;t++)if(layerIds[t]===skinLayer)for(let i=9*t;i<9*t+9;i+=3){
   const x=Math.abs(source[i]),y=source[i+1],z=source[i+2];
   if(x<=10&&y>=-24&&y<=3&&z>=95)nose.push(i);
   if(x<=12&&y>=-104&&y<=-70&&z>=72)chin.push(i);
  }
  samples={nose:Uint32Array.from(nose),chin:Uint32Array.from(chin)};bands.set(source,samples);
 }
 const gap=(patch:Uint32Array)=>{
  let nearest=Infinity;
  for(const i of patch)if(Math.abs(posed[i])<=w/2&&Math.abs(posed[i+1])<=h/2)nearest=Math.min(nearest,posed[i+2]);
  return Number.isFinite(nearest)?nearest:null;
 };
 return {noseMm:gap(samples.nose),chinMm:gap(samples.chin)};
}

export function facialContactText(contact:FacialContact){
 const describe=(v:number|null)=>v===null?'outside detector':v.toFixed(1)+' mm';
 return 'Model gap to detector: nose '+describe(contact.noseMm)+'; chin '+describe(contact.chinMm)+'.';
}
