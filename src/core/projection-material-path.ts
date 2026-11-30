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
