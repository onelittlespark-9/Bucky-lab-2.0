/** Local-only neutral-AP landmarks. These boxes are not clinical ROI definitions. */
export const symphysisPatches=[
 {label:'Screen left',x:207,y:238},{label:'Joint',x:215,y:238},{label:'Screen right',x:223,y:238},
 {label:'Screen left',x:207,y:249},{label:'Joint',x:215,y:249},{label:'Screen right',x:223,y:249},
] as const;

type Patch={label:string;centre:[number,number];bothRami:number;posteriorMm:number;total:number;
 primary:number;independentPrimary:number;baseline:number;transmitted:number};
export type SymphysisReceipt={candidateSha256:string;settings:{rotation:number;tubeAngleDeg:number;sidMm:number};
 sourceXSeparationMm:number;upper:Patch[];lower:Patch[]};

export function matchesSymphysisReceipt(value:unknown,hash:string):value is SymphysisReceipt{
 const r=value as Partial<SymphysisReceipt>|null;
 if(!r||r.candidateSha256!==hash||r.settings?.rotation!==0||r.settings.tubeAngleDeg!==0||r.settings.sidMm!==1100||
  !Array.isArray(r.upper)||r.upper.length!==3||!Array.isArray(r.lower)||r.lower.length!==3)return false;
 return [...r.upper,...r.lower].every((p,i)=>{
  const q=symphysisPatches[i];
  return p?.label===q.label&&p.centre?.[0]===q.x&&p.centre?.[1]===q.y&&
   [p.bothRami,p.posteriorMm,p.baseline,p.transmitted].every(v=>Number.isFinite(v)&&v>=0&&v<=255);
 });
}
