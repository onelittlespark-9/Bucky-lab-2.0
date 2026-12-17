// Offline attribution only. The central-depth ablation is never used in the app.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {loadAbdomenDensity,projectAbdomenDensity} from '../src/core/abdomen-density';
import {densitySourcePoint} from '../src/core/density-source-frame';
import {regionalScatterModel} from '../src/core/detector-physics';
import {poseRegionalMesh} from '../src/core/regional-mesh';
import {supportUprightCervicalLateral} from '../src/core/rigid-spine-support';
import {receptorPoint} from '../src/core/room-surface-projection';
import type {ElbowSettings} from '../src/core/mesh-elbow';

type Bounds={x0:number;x1:number;y0:number;y1:number;z0:number;z1:number};
type Meta={source:string;sourceBounds:Bounds;dimensions:[number,number,number];spacingMm:[number,number,number];landmarks:Record<string,Bounds>};
function pack(name:string,metaHash:string,volumeHash:string){
 const dir='public/anatomy/registered-'+name+'-spine/';
 const meta=readFileSync(dir+'source.json'),volume=readFileSync(dir+'density.bin');
 const hash=(v:Uint8Array)=>createHash('sha256').update(v).digest('hex');
 assert.equal(hash(meta),metaHash);assert.equal(hash(volume),volumeHash);
 return {meta:JSON.parse(meta.toString()) as Meta,volume};
}
const cervical=pack('cervical','3d83986a2a0600ea068b283fe554c47e71524484cd0aba61dc92c8d0e37f4bee','e484aa773e47dd1d53cbd8578cd231ceca378cf8a579a1fda7efae9b7f7bb0d9');
const thoracic=pack('thoracic','6d0699a6a56fa070f8165cd61aa83d91d9c613e0daa6890d8fbe300b32f83e9c','05a6e6c32d4ed5cc57176c1152355a9c784d9ee2582e4dc27d9cbba9212cbd07');
assert.equal(cervical.meta.source,thoracic.meta.source);
assert.deepEqual(cervical.meta.spacingMm,thoracic.meta.spacingMm);
for(const k of ['x0','x1','y0','y1'] as const)assert.equal(cervical.meta.sourceBounds[k],thoracic.meta.sourceBounds[k]);
const t1=thoracic.meta.landmarks.vertebrae_T1,c7=cervical.meta.landmarks.vertebrae_C7,c4=cervical.meta.landmarks.vertebrae_C4,c6=cervical.meta.landmarks.vertebrae_C6;
const [nx,ny]=cervical.meta.dimensions,plane=nx*ny*2;
assert.ok(t1.z0>=cervical.meta.sourceBounds.z0&&t1.z1<=cervical.meta.sourceBounds.z1);
function slice(p:typeof cervical,z:number){const i=(z-p.meta.sourceBounds.z0)*plane;return p.volume.subarray(i,i+plane);}
const xyEqual=(z:number)=>slice(cervical,z).equals(slice(thoracic,z));
const zone=[t1.z0-2,c7.z1+2];
for(let z=zone[0];z<=zone[1];z++)assert.ok(xyEqual(z),'Cervical and thoracic packs disagree at native slice '+z);
// Probe original geometry. No mixing packs or changing the position.
const region='Cervical spine',projection='Lateral erect';
const width=240,height=300,sidMm=1800,geometry={detectorWidthMm:width,detectorHeightMm:height,beam:'horizontal' as const};
const s:ElbowSettings={view:'AP',kVp:70,mAs:12.5,sidCm:180,tubeAngleDeg:0,rotation:0,flexion:0,patientX:0,patientY:0,field:{x:10,y:15,width:220,height:270},detector:{grid:false,seed:1,scatterStrength:.08,scatterModel:regionalScatterModel(region,projection,'registered-regional-density'),quantumNoise:false}};
assert.equal(s.detector!.scatterModel,'transmitted-single-scatter');
const fetch0=globalThis.fetch;
globalThis.fetch=async url=>new Response(new Uint8Array(readFileSync('public'+String(url))));
const mesh=await loadAbdomenDensity(region).finally(()=>{globalThis.fetch=fetch0});
const {pose,correctionMm}=supportUprightCervicalLateral(poseRegionalMesh(mesh,region,projection,0,0,0),geometry);
assert.ok(Math.abs(correctionMm-105.5)<1e-8);
const p=pose.abdomenPose!,d=p.density;
const point=(a:number,b:number,c:number)=>{
 const [x,y,z]=densitySourcePoint(a,b,c-cervical.meta.sourceBounds.z0,d.spacingMm,d.centre);
 const [u,v]=receptorPoint([x*p.cos-z*p.sin+p.x,y+p.y,x*p.sin+z*p.cos+p.z],{...geometry,sidMm,sourceDistanceMm:sidMm,tubeAngleDeg:0,field:s.field});
 return [width/2+u,height/2-v];
};
const span=(b:Bounds)=>{
 const all=[b.x0,b.x1].flatMap(x=>[b.y0,b.y1].flatMap(y=>[b.z0,b.z1].map(z=>point(x,y,z))));
 return [Math.min(...all.map(v=>v[0])),Math.min(...all.map(v=>v[1])),Math.max(...all.map(v=>v[0])),Math.max(...all.map(v=>v[1]))];
};
const axis=(a:number,b:number)=>(a+b)/2;
const minX=Math.min(c4.x0,c6.x0,c7.x0,t1.x0),maxX=Math.max(c4.x1,c6.x1,c7.x1,t1.x1);
const round=(x:number)=>+x.toFixed(3);
const cases=[null,8,16].map(pad=>{
 const hu=d.hu.slice();let removed=0;
 if(pad!==null)for(let i=0;i<hu.length;i++){
  const x=i%nx;
  if((x<minX-pad||x>maxX+pad)&&hu[i]!==-1024){hu[i]=-1024;removed++;}
 }
 for(let i=0;i<hu.length;i++)if(i%nx>=minX&&i%nx<=maxX)assert.equal(hu[i],d.hu[i]);
 return {pad,removed,image:projectAbdomenDensity({...p,density:{...d,hu}},s,width,height)};
});
const whole=projectAbdomenDensity(p,s,width,height);
assert.deepEqual(cases[0].image.radiograph,whole.radiograph);
assert.deepEqual(cases[0].image.lineIntegral,whole.lineIntegral);
for(const c of cases)assert.deepEqual(c.image.fieldMask,whole.fieldMask);
const quantile=(v:number[],q:number)=>v.sort((a,b)=>a-b)[Math.floor(v.length*q)];
const results=Object.entries({C4:c4,C6:c6,C7:c7,T1:t1}).map(([level,b])=>{
 const box=span(b),margin=Math.min(box[0]-s.field.x,box[1]-s.field.y,s.field.x+s.field.width-box[2],s.field.y+s.field.height-box[3]);
 assert.ok(margin>0);
 const [col,row]=point(axis(b.x0,b.x1),axis(b.y0,b.y1),axis(b.z0,b.z1)).map(Math.floor);
 const ids=Array.from({length:17*21},(_,i)=>(row-8+Math.floor(i/21))*width+col-10+i%21);
 assert.ok(ids.every(i=>whole.fieldMask[i]));
 return {level,box:box.map(round),fieldMargin:round(margin),col,row,counts:cases.map(({pad,image})=>{
  const response=image.detectorResponse!;
  const med=(arr:ArrayLike<number>)=>round(quantile(ids.map(i=>arr[i]),.5));
  const contrast=(f:(i:number)=>number)=>round(quantile(ids.map(f),.9)-quantile(ids.map(f),.1));
  return {pad,line:med(image.lineIntegral),primary:med(response.primary),scatter:med(response.scatter),lineContrast:contrast(i=>image.lineIntegral[i]),expectedContrast:contrast(i=>response.expectedLine[i]),grayContrast:contrast(i=>image.radiograph[i*4])};
 })};
});
const junction=results.slice(-2);
for(const v of junction){
 const [baseline,thin,wide]=v.counts;
 assert.ok(v.fieldMargin>=7);
 assert.ok(baseline.primary<1&&baseline.line>11);
 assert.ok(wide.primary>70&&thin.primary>wide.primary);
 assert.ok(wide.line<baseline.line-5&&thin.line<wide.line);
}
// This is not isolated to the junction: the upper-level control also changes.
assert.ok(results[0].counts[2].primary>100*results[0].counts[0].primary);
const report={junctionNativeSlices:zone,uniformBytes:(zone[1]-zone[0]+1)*plane,correctionMm,sourceBand:[minX,maxX],results};
console.log(JSON.stringify(report,null,2));
if(process.argv[2])for(const {pad,image} of cases){
 const gray=image.radiograph.filter((_,i)=>i%4===0);
 writeFileSync(process.argv[2]+'-'+(pad??'baseline')+'.pgm',Buffer.concat([Buffer.from(`P5\n${width} ${height}\n255\n`),Buffer.from(gray)]));
}
