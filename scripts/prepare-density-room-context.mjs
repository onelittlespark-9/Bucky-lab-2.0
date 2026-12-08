import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {REGISTERED_DENSITY_REGIONS,densityRegionSlug} from '../src/core/registered-density-regions.ts';

import {DENSITY_ROOM_CONTEXT_DIR,DENSITY_ROOM_CONTEXT_FRAME,densitySourcePoint} from '../src/core/density-source-frame.ts';

const source='public/cases/totalseg-s1397';
const out='public/anatomy/'+DENSITY_ROOM_CONTEXT_DIR;
const sha=b=>createHash('sha256').update(b).digest('hex');
const m=JSON.parse(await readFile(source+'/manifest.json','utf8'));
if(m.source.case!=='s1397'||m.source.licence!=='CC BY 4.0')throw Error('Wrong room context source');
const [nx,ny,nz]=m.dimensions,[sx,sy,sz]=m.spacingMm,plane=nx*ny;
const raw=gunzipSync(await readFile(source+'/volume.i16.gz'));
if(raw.length!==plane*nz*2)throw Error('Wrong room context source shape');

// Like the regional crops, select the body, not the detached scanner table.
// No intensity data, identifying metadata or section data leave the build.
const closed=new Int32Array(plane*nz),queue=new Int32Array(closed.length);
let mark=0,best=0,bestSize=0;
for(let i=0;i<closed.length;i++){
 if(closed[i]||raw.readInt16LE(i*2)<=-350)continue;
 let head=0,tail=0;mark++;
 function visit(j){if(!closed[j]&&raw.readInt16LE(j*2)>-350){closed[j]=mark;queue[tail++]=j;}}
 visit(i);
 while(head<tail){
  const j=queue[head++],x=j%nx,y=Math.floor(j/nx)%ny;
  if(x>0)visit(j-1);if(x<nx-1)visit(j+1);
  if(y>0)visit(j-nx);if(y<ny-1)visit(j+nx);
  if(j>=plane)visit(j-plane);if(j+plane<closed.length)visit(j+plane);
 }
 if(tail>bestSize){bestSize=tail;best=mark;}
}
if(bestSize<closed.length*.1)throw Error('Body component missing from full source');

// Derive exterior from the only selected body surface. Seal internal air
// per section, then average occupancy on a padded grid and low-pass in
// each direction twice. March the resulting *interpolated* boundary, not cube faces.
const step=3,X=Math.ceil(nx/step)+2,Y=Math.ceil(ny/step)+2,Z=Math.ceil(nz/step)+2;
const stride=[1,X,X*Y],counts=new Uint8Array(X*Y*Z),samples=counts.slice();
const visited=new Uint8Array(plane),q=new Int32Array(plane);
for(let z=0;z<nz;z++){
 visited.fill(0);
 let head=0,tail=0,offset=z*plane;
 const visit=i=>{if(!visited[i]&&closed[offset+i]!==best){visited[i]=1;q[tail++]=i;}};
 for(let x=0;x<nx;x++){visit(x);visit((ny-1)*nx+x);}
 for(let y=0;y<ny;y++){visit(y*nx);visit(y*nx+nx-1);}
 while(head<tail){
  const i=q[head++],x=i%nx,y=Math.floor(i/nx);
  if(x>0)visit(i-1);if(x<nx-1)visit(i+1);if(y>0)visit(i-nx);if(y<ny-1)visit(i+nx);
 }
 for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
  const k=((Math.floor(z/step)+1)*Y+Math.floor(y/step)+1)*X+Math.floor(x/step)+1;
  samples[k]++;if(!visited[y*nx+x])counts[k]++;
 }
}
let field=Float32Array.from(counts,(c,i)=>samples[i]?c/samples[i]:0);
for(const d of [...stride,...stride]){
 const next=new Float32Array(field.length);
 for(let z=1;z<Z-1;z++)for(let y=1;y<Y-1;y++)for(let x=1;x<X-1;x++){
  const i=(z*Y+y)*X+x;next[i]=(field[i]*2+field[i-d]+field[i+d])/4;
 }
 field=next;
}
const corners=Array.from({length:8},(_,j)=>[j&1,(j>>1)&1,j>>2]);
const offsets=corners.map(([x,y,z])=>x+y*X+z*X*Y);
const tetra=[[0,1,3,7],[0,3,2,7],[0,2,6,7],[0,6,4,7],[0,4,5,7],[0,5,1,7]];
const verts=[],iso=.48;
for(let z=0;z<Z-1;z++)for(let y=0;y<Y-1;y++)for(let x=0;x<X-1;x++){
 const i=(z*Y+y)*X+x,v=offsets.map(d=>field[i+d]);
 if(v.every(n=>n>=iso)||v.every(n=>n<iso))continue;
 function edge(a,b){
  const t=(iso-v[a])/(v[b]-v[a]),A=corners[a],B=corners[b];
  // The first non-padding sample is the average of indices 0,1,2.
  // Use the same metric basis as the regional density surface and the inverse exposure rays.
  const idx=(g,d)=>(g+d-1)*step+(step-1)/2;
  return densitySourcePoint(idx(x,A[0]+t*(B[0]-A[0])),idx(y,A[1]+t*(B[1]-A[1])),idx(z,A[2]+t*(B[2]-A[2])),[sx,sy,sz]);
 }
 for(const cell of tetra){
  const inside=cell.filter(k=>v[k]>=iso),outside=cell.filter(k=>v[k]<iso);
  if(!inside.length||!outside.length)continue;
  const d=[0,1,2].map(axis=>outside.reduce((sum,k)=>sum+corners[k][axis]/outside.length,0)-inside.reduce((sum,k)=>sum+corners[k][axis]/inside.length,0));
  function tri(a,b,c){
   const u=b.map((n,k)=>n-a[k]),v=c.map((n,k)=>n-a[k]);
   const dot=-(u[1]*v[2]-u[2]*v[1])*d[0]+(u[2]*v[0]-u[0]*v[2])*d[2]+(u[0]*v[1]-u[1]*v[0])*d[1];
   verts.push(...a,...(dot<0?c:b),...(dot<0?b:c));
  }
  if(inside.length===1){const [a]=inside;tri(...outside.map(b=>edge(a,b)));}
  if(inside.length===3){const [a]=outside;const [p,q,r]=inside.map(b=>edge(a,b));tri(p,r,q);}
  if(inside.length===2){
   const [a,b]=inside,[c,d]=outside,p=edge(a,c),q=edge(a,d),r=edge(b,d),s=edge(b,c);
   tri(p,q,r);tri(p,r,s);
  }
 }
}
if(verts.length%9||verts.length<18000||verts.length>1800000)throw Error('Unexpected optical mesh size');
const bytes=Buffer.alloc(verts.length*2);
for(let i=0;i<verts.length;i++)bytes.writeInt16LE(Math.round(verts[i]*10),i*2);
const regions={};
for(const region of REGISTERED_DENSITY_REGIONS){
 const slug=densityRegionSlug(region),r=JSON.parse(await readFile('public/anatomy/registered-'+slug+'/source.json','utf8'));
 if(r.dimensions[0]!==nx||r.dimensions[1]!==ny||r.spacingMm.some((v,i)=>v!==m.spacingMm[i]))throw Error('Regional context registration mismatch');
 regions[slug]={densitySha256:r.sha256,centre:[r.centre[0],r.centre[1],r.centre[2]+r.sourceBounds.z0]};
}
await mkdir(out,{recursive:true});
await writeFile(out+'/exterior.i16',bytes);
await writeFile(out+'/source.json',JSON.stringify({version:2,frame:DENSITY_ROOM_CONTEXT_FRAME,scaleMm:.1,sourceCase:'s1397',licence:'CC BY 4.0',spacingMm:m.spacingMm,sourceDimensions:m.dimensions,sourceSha256:sha(raw),meshSha256:sha(bytes),triangles:verts.length/9,regions},null,2)+'\n');
console.log('Prepared registered room exterior:',verts.length/9,'triangles;',bytes.length,'bytes');
