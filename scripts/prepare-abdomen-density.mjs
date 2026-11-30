import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
const root='public/cases/regional/male/abdomen-pelvis',out='public/anatomy/registered-abdomen';
const m=JSON.parse(await readFile(root+'/manifest.json','utf8')),regions=JSON.parse(await readFile('public/cases/totalseg-s1397/regions.json','utf8')).regions;
if(m.source.case!=='s1397'||m.source.licence!=='CC BY 4.0'||!m.provenance.clinicalSource)throw Error('Wrong abdominal source');
const [nx,ny,nz]=m.dimensions,n=nx*ny*nz,b=m.coverage.sourceBounds,sp=m.spacingMm;
let raw=gunzipSync(await readFile(root+'/volume.i16.gz'));
if(raw.length!==n*2){
 const [X,Y,Z]=m.coverage.sourcePatient.dimensions;
 if(raw.length!==X*Y*Z*2)throw Error('Invalid source volume size');
 const crop=Buffer.alloc(n*2);let offset=0;
 for(let z=b.z0;z<=b.z1;z++)for(let y=b.y0;y<=b.y1;y++){const start=((z*Y+y)*X+b.x0)*2;raw.copy(crop,offset,start,start+nx*2);offset+=nx*2;}raw=crop;
}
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
if(Math.min(fat,gas,bone)<100)throw Error('Source lacks measurable fat, enclosed air or bone density');
const left=regions.kidney_left.bounds,right=regions.kidney_right.bounds,spine=regions.vertebrae_L4.bounds,bladder=regions.urinary_bladder.bounds,hipL=regions.hip_left.bounds,hipR=regions.hip_right.bounds;
const mid=(v,a)=>(v[a+'0']+v[a+'1'])/2;
if(mid(left,'x')>=mid(right,'x')||mid(bladder,'y')<=mid(spine,'y')||mid(left,'z')<=mid(bladder,'z'))throw Error('Source anatomical axis orientation not verified');
const centre=[(mid(hipL,'x')+mid(hipR,'x'))/2-b.x0, (ny-1)/2, (hipL.z1+hipR.z1)/2-b.z0];
await mkdir(out,{recursive:true});await writeFile(out+'/density.bin',raw);
await writeFile(out+'/source.json',JSON.stringify({source:'TotalSegmentator v2.0.1 s1397 / PyVista, CC BY 4.0',doi:'10.5281/zenodo.10047292',licence:'CC BY 4.0',dimensions:m.dimensions,spacingMm:sp,centre,sha256:createHash('sha256').update(raw).digest('hex'),densityCounts:{fat,gas,bone},landmarks:{kidney_left:left,kidney_right:right,vertebrae_L4:spine,urinary_bladder:bladder,hip_left:hipL,hip_right:hipR},sourceBounds:b,limitations:'Source density-derived preview, approximately 3 mm original sampling, no independently labelled organs in preview; enclosed air is not a specific bowel gas segmentation; clinical coverage and projection acceptance pending.'},null,2));
console.log('Registered abdominal density pack',n,'voxels', {fat,gas,bone,centre});
