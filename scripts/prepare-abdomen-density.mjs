import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
const root='public/cases/totalseg-s1397';
const m=JSON.parse(await readFile(root+'/manifest.json','utf8')),regions=JSON.parse(await readFile('public/cases/totalseg-s1397/regions.json','utf8')).regions;
if(m.source.case!=='s1397'||m.source.licence!=='CC BY 4.0'||!m.provenance.clinicalSource)throw Error('Wrong abdominal source');
const [nx,ny,NZ]=m.dimensions,sp=m.spacingMm,full=gunzipSync(await readFile(root+'/volume.i16.gz'));
if(full.length!==nx*ny*NZ*2)throw Error('Invalid full source volume size');
const bounds=name=>{const b=regions[name]?.bounds;if(!b)throw Error('Missing landmark '+name);return b;};
const mid=(v,a)=>(v[a+'0']+v[a+'1'])/2;
const left=bounds('kidney_left'),right=bounds('kidney_right'),spine=bounds('vertebrae_L4'),bladder=bounds('urinary_bladder'),hipL=bounds('hip_left'),hipR=bounds('hip_right');
if(mid(left,'x')>=mid(right,'x')||mid(bladder,'y')<=mid(spine,'y')||mid(left,'z')<=mid(bladder,'z'))throw Error('Source anatomical axis orientation not verified');
const configurations=[
 {slug:'abdomen',centre:[(mid(hipL,'x')+mid(hipR,'x'))/2,(ny-1)/2,(hipL.z1+hipR.z1)/2],range:[0,156],landmarks:['kidney_left','kidney_right','urinary_bladder','hip_left','hip_right'],gasRequired:true},
 {slug:'pelvis',centre:[(mid(hipL,'x')+mid(hipR,'x'))/2,(ny-1)/2,35],range:[0,100],landmarks:['hip_left','hip_right','sacrum','femur_left','femur_right']},
 ...[['lumbar-spine','vertebrae_L3','L',5,0,150],['thoracic-spine','vertebrae_T6','T',12,50,235],['cervical-spine','vertebrae_C4','C',7,140,NZ]].map(([slug,centreName,level,count,lo,hi])=>{const c=bounds(centreName);return {slug,centre:[mid(c,'x'),mid(c,'y'),mid(c,'z')],range:[lo,hi],landmarks:Array.from({length:count},(_,i)=>'vertebrae_'+level+(i+1))};})
];
for(const cfg of configurations){
 const out='public/anatomy/registered-'+cfg.slug,lo=cfg.range[0],hi=Math.min(NZ,cfg.range[1]),nz=hi-lo,n=nx*ny*nz,b={x0:0,x1:nx-1,y0:0,y1:ny-1,z0:lo,z1:hi-1};
 const raw=Buffer.from(full.subarray(lo*nx*ny*2,hi*nx*ny*2));
const hu=new Int16Array(n);for(let i=0;i<n;i++)hu[i]=raw.readInt16LE(i*2);
// Largest connected thresholded body component excludes detached scanner table.
// Restore enclosed low-density bowel contents using per-slice exterior flood.
const labels=new Int32Array(n),queue=new Int32Array(n);let id=0,best=0,bestSize=0;
const flood=(start,mark)=>{let r=0,w=1;queue[0]=start;labels[start]=mark;while(r<w){const i=queue[r++],x=i%nx,y=Math.floor(i/nx)%ny,z=Math.floor(i/(nx*ny));for(const j of [x>0?i-1:-1,x<nx-1?i+1:-1,y>0?i-nx:-1,y<ny-1?i+nx:-1,z>0?i-nx*ny:-1,z<nz-1?i+nx*ny:-1])if(j>=0&&!labels[j]&&hu[j]>-350){labels[j]=mark;queue[w++]=j;}}return w;};
for(let i=0;i<n;i++)if(!labels[i]&&hu[i]>-350){const size=flood(i,++id);if(size>bestSize){best=id;bestSize=size;}}
if(bestSize<n*.05)throw Error('Source body component too small');
let fat=0,gas=0,bone=0;const slice=nx*ny,visited=new Uint8Array(slice),q=new Int32Array(slice);
for(let z=0;z<nz;z++){
 visited.fill(0);let r=0,w=0,offset=z*slice;
 const add=i=>{if(!visited[i]&&labels[offset+i]!==best){visited[i]=1;q[w++]=i;}};
 for(let x=0;x<nx;x++){add(x);add((ny-1)*nx+x);}for(let y=0;y<ny;y++){add(y*nx);add(y*nx+nx-1);}
 while(r<w){const i=q[r++],x=i%nx,y=Math.floor(i/nx);if(x>0)add(i-1);if(x<nx-1)add(i+1);if(y>0)add(i-nx);if(y<ny-1)add(i+nx);}
 for(let i=0;i<slice;i++){const j=offset+i;if(visited[i])hu[j]=-1000;else{if(hu[j]>=-190&&hu[j]<=-30)fat++;if(hu[j]<-500)gas++;if(hu[j]>250)bone++;}raw.writeInt16LE(hu[j],j*2);}
}
if(Math.min(fat,bone)<100||(cfg.gasRequired&&gas<100))throw Error('Missing measured density classes '+cfg.slug);
const centre=[cfg.centre[0],cfg.centre[1],cfg.centre[2]-lo],landmarks=Object.fromEntries(cfg.landmarks.map(name=>{const v=bounds(name);if(v.z0<lo||v.z1>=hi)throw Error('Source landmark truncated by regional crop '+name);return [name,v];}));
await mkdir(out,{recursive:true});await writeFile(out+'/density.bin',raw);
await writeFile(out+'/source.json',JSON.stringify({source:'TotalSegmentator v2.0.1 s1397 / PyVista, CC BY 4.0',doi:'10.5281/zenodo.10047292',licence:'CC BY 4.0',dimensions:[nx,ny,nz],spacingMm:sp,centre,sha256:createHash('sha256').update(raw).digest('hex'),densityCounts:{fat,gas,bone},region:cfg.slug,landmarks,sourceBounds:b,limitations:'Source density-derived preview, approximately 3 mm original sampling, no independently labelled organs in preview; enclosed air is not a specific bowel gas segmentation; clinical coverage and projection acceptance pending.'},null,2));
console.log('Registered density pack',cfg.slug,n,'voxels', {fat,gas,bone,centre});
}
