// Material classes derived from registered anatomical names, never fabricated gas geometry.
export type RegionalMaterial='bone'|'envelope'|'gas'|'lung'|'fat'|'organ'|'muscle'|'connective';
export function classifyRegionalMaterial(name:string,kind:string|undefined,bone:boolean,connective=false):RegionalMaterial{
 const n=name.toLowerCase();
 if(bone||kind==='bone')return 'bone';
 if(kind==='envelope')return 'envelope';
 if(kind==='airway'||/bowel_gas|gastric_gas|sinus_air|air_lumen/.test(n))return 'gas';
 if(kind==='lung')return 'lung';
 if(/adipose|\bfat\b|ct_hu_fat/.test(n))return 'fat';
 if(connective)return 'connective';
 if(/liver|spleen|kidney|renal|pancreas|bladder|stomach|colon|intestine|rectum|gallbladder|uterus|prostate/.test(n))return 'organ';
 return 'muscle';
}
export type MaterialLengths=Partial<Record<RegionalMaterial,number>>;
export function materialBudget(envelope:number,lengths:MaterialLengths,softFraction:number){
 let remaining=Math.max(0,envelope);
 const take=(n:number)=>{const v=Math.max(0,Math.min(remaining,n));remaining-=v;return v;};
 const bone=take(lengths.bone??0),gas=take(lengths.gas??0),lung=take(lengths.lung??0),organ=take(lengths.organ??0),connective=take(lengths.connective??0),muscle=take(lengths.muscle??0),fat=take(lengths.fat??0);
 const residualSoft=remaining*Math.max(0,Math.min(1,softFraction));
 return {bone,gas,lung,organ,connective,muscle:muscle+residualSoft,fat:fat+remaining-residualSoft};
}
