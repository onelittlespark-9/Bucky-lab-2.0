/** Winding-independent path through closed, possibly disconnected material surfaces.
 * Coincident triangle-edge hits are collapsed; unpaired rays are rejected rather
 * than filling a gap with invented tissue. Depths and returned lengths are mm. */
export function pairedMaterialPath(hits: number[], entry: number, exit: number): number {
 if (!Number.isFinite(entry) || !Number.isFinite(exit) || exit <= entry || hits.length < 2) return 0;
 const depths = hits.filter(Number.isFinite).sort((a,b)=>a-b);
 const unique: number[] = [];
 for (const z of depths) if (!unique.length || z-unique[unique.length-1]>1e-3) unique.push(z);
 if (unique.length % 2 !== 0) return 0;
 let length=0;
 for (let i=0;i<unique.length;i+=2) length+=Math.max(0,Math.min(exit,unique[i+1])-Math.max(entry,unique[i]));
 return length;
}

/** RadRegistry abdomen atlas: include the renal region and pubic symphysis on
 * supine AP. Full receptor is a starting field, not proof of anatomy coverage.
 * https://www.radregistryprep.com/atlas/abdomen */
export function regionalPresetField(region:string) {
 return ['Chest','Abdomen','Pelvis','Lumbar spine','Thoracic spine','Cervical spine'].includes(region)?{x:0,y:0,width:100,height:100}:{x:10,y:10,width:80,height:80};
}

export type DepthInterval = readonly [number, number];

/** Closed oriented surfaces: zero winding is air, nonzero winding is tissue.
 * Same-facing hits from a shared triangle edge count once. Overlapping closed
 * shells are a union, whereas gaps between separate shells stay unfilled. */
export function orientedMaterialIntervals(hits: number[]): DepthInterval[] | null {
 const roots: {z:number; sign:number}[]=[];
 for(let i=0;i<hits.length;i+=2)roots.push({z:hits[i],sign:hits[i+1]});
 roots.sort((a,b)=>a.z-b.z);
 const intervals:DepthInterval[]=[];
 let winding=0,start=0;
 for(let i=0;i<roots.length;){
  const z=roots[i].z;
  let positive=0,negative=0;
  do{if(roots[i].sign>0)positive++;else negative++;i++;}while(i<roots.length&&roots[i].z-z<.001);
  // Opposite-facing coincident walls of contiguous layers cancel.
  const next=winding+Math.sign(positive-negative);
  if(!winding&&next)start=z;
  if(winding&&!next&&z>start)intervals.push([start,z]);
  winding=next;
 }
 return winding?null:intervals;
}

/** Union clipped source intervals before subtracting a separate tissue volume. */
export function occupiedPath(intervals: readonly DepthInterval[], exclusions: readonly DepthInterval[], entry: number, exit: number): number {
 const ordered=intervals.map(([a,b])=>[Math.max(entry,a),Math.min(exit,b)] as DepthInterval).filter(([a,b])=>b>a).sort((a,b)=>a[0]-b[0]);
 let length=0,lo=Infinity,hi=-Infinity;
 const surviving=(a:number,b:number)=>Math.max(0,b-a)-exclusions.reduce((total,[c,d])=>total+Math.max(0,Math.min(b,d)-Math.max(a,c)),0);
 for(const [a,b] of ordered){
  if(a<=hi){hi=Math.max(hi,b);continue;}
  if(hi>lo)length+=surviving(lo,hi);
  lo=a;hi=b;
 }
 if(hi>lo)length+=surviving(lo,hi);
 return Math.max(0,length);
}

/** Partition registered airway attenuation by actual depth, not coincident
 * 2D outlines. Union overlapping airway pieces and leave the heart out of
 * the aerated lung volume. All paths are clipped to the exterior chord. */
export function airwayMaterialPaths(air:readonly DepthInterval[],lungs:readonly DepthInterval[],heart:readonly DepthInterval[],entry:number,exit:number){
 const overlap:DepthInterval[]=[];
 for(const [a,b] of air)for(const [c,d] of lungs){
  const lo=Math.max(a,c),hi=Math.min(b,d);
  if(hi>lo)overlap.push([lo,hi]);
 }
 return {total:occupiedPath(air,[],entry,exit),inLung:occupiedPath(overlap,heart,entry,exit)};
}
