// Offline research only. Do not infer normal joint width or change the app's AP setup.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {orientedMaterialIntervals} from '../src/core/projection-material-path';
import {processRegionalImage} from '../src/core/regional-image';
import {decodeRegionalMesh,poseRegionalMesh,type RegionalRegistration} from '../src/core/regional-mesh';
import {auditPelvisPaths} from './pelvis-path-review';
import {exposeReview,receptor,reviewSettings} from './pelvis-review/exposure';
import {matchesSymphysisReceipt,symphysisPatches} from './pelvis-review/symphysis';
import {supportSharedPelvis} from './pelvis-review/support';

const dir=process.argv[2]??'scripts/pelvis-review/data';
const meta=JSON.parse(await readFile(join(dir,'candidate.json'),'utf8')) as {
 qualified:boolean;method:string;sourceSha256:string;sha256:string;registration:RegionalRegistration;
 trialSummaries:{angle:number;x:number;y:number;imageSha256:string}[];
};
const pack=await readFile(join(dir,'candidate.bin'));
const sha=(bytes:Uint8Array|Uint8ClampedArray)=>createHash('sha256').update(bytes).digest('hex');
assert.equal(meta.method,'native-contours');
assert.equal(meta.qualified,false);
assert.equal(meta.sourceSha256,'3ef52a612642317c6080f862a397cf952d31f1bb8a8f463515a6d5633e0eb787');
assert.equal(sha(pack),meta.sha256);
assert.deepEqual(meta.registration.bones,['spine_lumbar','pelvis','femur_l','femur_r']);
const mesh={...decodeRegionalMesh(Uint8Array.from(pack).buffer),registration:meta.registration};
const {pose}=supportSharedPelvis(poseRegionalMesh(mesh,'Pelvis','AP',0,0,0));

// The input packs sacrum/coccyx and both hip bones under one label. Recover
// its disconnected shells, without moving, filling or relabelling any surface.
const offsets=Array.from(mesh.layers.keys()).filter(i=>mesh.layers[i]===1).map(i=>i*9);
const parent=offsets.map((_,i)=>i);
const root=(i:number):number=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};
const vertices=new Map<string,number>();
for(const [k,o] of offsets.entries())for(let j=o;j<o+9;j+=3){
 const key=mesh.positions.subarray(j,j+3).join(',');
 const prior=vertices.get(key);
 if(prior===undefined)vertices.set(key,k);else parent[root(k)]=root(prior);
}
const shells=new Map<number,number[]>();
offsets.forEach((o,i)=>{const id=root(i);if(!shells.has(id))shells.set(id,[]);shells.get(id)!.push(o);});
assert.equal(shells.size,3);
const bounds=(s:number[])=>{
 const xs=s.flatMap(o=>[mesh.positions[o],mesh.positions[o+3],mesh.positions[o+6]]);
 return [Math.min(...xs),Math.max(...xs)] as const;
};
const components=[...shells.values()].sort((a,b)=>bounds(a)[0]-bounds(b)[0]);
const [screenLeft,posterior,screenRight]=components;
const leftBounds=bounds(screenLeft),rightBounds=bounds(screenRight);
assert.ok(leftBounds[1]<0&&rightBounds[0]>0&&bounds(posterior)[0]<0&&bounds(posterior)[1]>0);
const sourceXSeparationMm=rightBounds[0]-leftBounds[1]; // Bound, not a joint-space measurement.

const {width:w,height:h}=receptor,settings=reviewSettings(0,0,0),sid=settings.sidCm!*10;
const control=exposeReview(pose,settings),scatter=exposeReview(pose,reviewSettings(0,0,0,'transmitted'));
assert.equal(sha(control.radiograph),meta.trialSummaries.find(t=>!t.angle&&!t.x&&!t.y)?.imageSha256);
assert.deepEqual(scatter.lineIntegral,control.lineIntegral);
assert.deepEqual(scatter.fieldMask,control.fieldMask);
assert.deepEqual(scatter.detectorResponse!.primary,control.detectorResponse!.primary);
const audit=auditPelvisPaths(pose,settings,w,h,undefined,true);
const noiseless=(r:typeof control)=>{
 const signal=r.detectorResponse!.expectedLine;
 return processRegionalImage('Pelvis',signal,r.lineIntegral,r.fieldMask,w,h,signal);
};
const a=noiseless(control),b=noiseless(scatter);
function path(shell:number[],x:number,y:number){
 const u=x+.5-w/2,v=h/2-y-.5;
 const hits:number[]=[];
 for(const o of shell){
  // Ray through a detector pixel: (u,v,0) to source (0,0,SID).
  // Intersect the ray by flattening its direction onto each triangle vertex.
  const p=(i:number)=>{
   const z=pose.positions[i+2],s=(sid-z)/sid;
   return [pose.positions[i]-u*s,pose.positions[i+1]-v*s,z] as const;
  };
  const A=p(o),B=p(o+3),C=p(o+6);
  const bx=B[0]-A[0],by=B[1]-A[1],cx=C[0]-A[0],cy=C[1]-A[1],d=bx*cy-by*cx;
  if(Math.abs(d)<1e-10)continue;
  const f=(A[1]*cx-A[0]*cy)/d,g=(A[0]*by-A[1]*bx)/d;
  if(f<0||g<0||f+g>1)continue;
  hits.push(A[2]+f*(B[2]-A[2])+g*(C[2]-A[2]),Math.sign(d));
 }
 const intervals=orientedMaterialIntervals(hits);
 assert.ok(intervals,'Unpaired shell intersections at '+x+','+y);
 return intervals.reduce((s,[z0,z1])=>s+z1-z0,0);
}
const mean=(xs:number[])=>xs.reduce((s,v)=>s+v,0)/xs.length;
// Equal-width patches anatomically selected from the projected pubic rami
// and intervening joint, not selected by display code or maximum contrast.
type Sample={bothRami:number;posteriorMm:number;total:number;independentPrimary:number;primary:number;baseline:number;transmitted:number};
function patch(label:string,cx:number,cy:number){
 const rays:Sample[]=[];
 for(let y=cy-1;y<=cy+1;y++)for(let x=cx-1;x<=cx+1;x++){
  const i=y*w+x,paths=components.map(s=>path(s,x,y)),bothRami=paths[0]+paths[2],total=bothRami+paths[1];
  assert.equal(control.fieldMask[i],1);
  assert.ok(Math.abs(total-audit.bonePaths![1][i])<.01,'Independent shell paths do not reconstruct the grouped pelvis path');
  rays.push({bothRami,posteriorMm:paths[1],total,independentPrimary:audit.lineIntegral[i],
   primary:control.lineIntegral[i],baseline:a[i*4],transmitted:b[i*4]});
 }
 const avg=Object.fromEntries(Object.keys(rays[0]).map(k=>[k,mean(rays.map(r=>r[k as keyof Sample]))]));
 return {label,centre:[cx,cy] as [number,number],...avg} as {label:string;centre:[number,number]} & Sample;
}
const patches=symphysisPatches.map(({label,x,y})=>patch(label,x,y));
const upper=patches.slice(0,3),lower=patches.slice(3);
const first=upper[1],second=lower[1];
assert.equal(first.bothRami,0,'Open anterior joint required at upper sample');
assert.equal(second.bothRami,0,'Open anterior joint required at lower sample');
assert.ok(first.posteriorMm>8&&first.posteriorMm<12,'Upper gap must have posterior bony superimposition');
assert.equal(second.posteriorMm,0,'Lower gap must provide a clear control');
const separation=(band:typeof upper,key:'primary'|'baseline'|'transmitted')=>(band[0][key]+band[2][key])/2-band[1][key];
assert.ok(separation(upper,'primary')>0&&separation(lower,'primary')>2*separation(upper,'primary'));
assert.ok(separation(upper,'transmitted')>separation(upper,'baseline')+3);
assert.ok(separation(lower,'transmitted')>2*separation(upper,'transmitted'));
assert.ok(patches.every(p=>Math.abs(p.primary-p.independentPrimary)<1e-5));
console.table(patches);
const result={candidateSha256:meta.sha256,settings:{rotation:0,tubeAngleDeg:0,sidMm:sid},sourceXSeparationMm,upper,lower};
assert.ok(matchesSymphysisReceipt(result,meta.sha256));
await writeFile(process.argv[3]??join(dir,'symphysis.json'),JSON.stringify(result,null,2)+'\n');
