// Offline diagnostic only: instrument a disposable copy of the exact projector.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {loadRegisteredChestCandidate,poseRegionalMesh} from '../src/core/regional-mesh';
import {projectElbow,type ElbowSettings} from '../src/core/mesh-elbow';
import {chestDisplayOrientation} from '../src/core/radiograph-orientation';
import {regionalScatterModel} from '../src/core/detector-physics';

const asset='public/anatomy/radregistry-chest/chest';
const [meshBytes,meta]=await Promise.all([readFile(asset+'.meshpack.bin'),readFile(asset+'.json')]);
const sha=(buf:Uint8Array)=>createHash('sha256').update(buf).digest('hex');
assert.equal(sha(meshBytes),'47808034e6ff27b0317f14c7d39f8ef06a0bac7e2e261f933b989ea2e6c62ff8');
assert.equal(sha(meta),'67b0cb7ce615f8e811f6fc64e56a5d4c29615b98cc6877fae133322e8963a2ba');
const mesh=await loadRegisteredChestCandidate(new File([new Uint8Array(gunzipSync(meshBytes))],'chest.bin'),new File([new Uint8Array(meta)],'chest.json'));
const pose=poseRegionalMesh(mesh,'Chest','PA erect',0,0,0);
const flip=chestDisplayOrientation(pose,'PA erect')!.flip;
const width=350,height=430,sidCm=180,n=width*height;
const full={x:0,y:0,width,height},tight={x:17.5,y:27.5,width:315,height:315};
const settings:ElbowSettings={view:'AP',rotation:0,flexion:0,patientX:0,patientY:0,kVp:125,mAs:2,sidCm,field:full,detector:{grid:true,seed:1,quantumNoise:false,scatterStrength:.08,scatterModel:regionalScatterModel('Chest','PA erect',mesh.registration!.sourceKind)}};
assert.equal(settings.detector!.scatterModel,'transmitted-single-scatter');
const dummy={triangles:[],medial:[0,0,0] as [number,number,number],lateral:[1,0,0] as [number,number,number]};
const detector={width,height};
const index=(x:number,y:number)=>y*width+(flip?width-1-x:x);
const source=await readFile('src/core/mesh-elbow.ts','utf8');
const tap='   const lung=envelope&&skin?occupiedPath(lungs,heart,skin.entry[i],skin.exit[i]):0;';
assert.equal(source.split(tap).length,2,'Review any upstream change before reusing this probe');
const traceDefinition='\nexport let tracedLung: Float64Array, tracedSource: Float64Array;\n';
const initialization=' const {width:w,height:h}=detector,n=w*h;';
assert.equal(source.split(initialization).length,2);
// Keep temporary instrument outside src and rebase relative core imports.
// Unique directory, removed even if the test fails. Never revise the runtime file.
const dir=await mkdtemp('scripts/.basal-probe-');
const path=dir+'/mesh-elbow.ts';
const stages:{primary:Float32Array;adjusted:Float32Array;gray:Uint8ClampedArray;lung:Float64Array;source:Float64Array;mask:Uint8Array}[]=[];
try{
 const instrument=traceDefinition+source.replace(initialization,initialization+' tracedLung=new Float64Array(n); tracedSource=new Float64Array(n);')
  .replace(tap,tap+'\n   tracedLung[i]=lung; tracedSource[i]=occupiedPath(lungs,[], -Infinity,Infinity);')
  .replace(/(from ['"])\.\//g,'$1../../src/core/');
 await writeFile(path,instrument);
 const probe=await import('../'+path) as {projectElbow:typeof projectElbow;tracedLung:Float64Array;tracedSource:Float64Array};
 for(const field of [full,tight]){
  const raw=projectElbow(dummy,{...settings,field},pose,detector);
  const measured=probe.projectElbow(dummy,{...settings,field},pose,detector);
  assert.deepEqual(measured.radiograph,raw.radiograph);
  assert.deepEqual(measured.lineIntegral,raw.lineIntegral);
  assert.deepEqual(measured.displayLine,raw.displayLine);
  assert.deepEqual(measured.fieldMask,raw.fieldMask);
  stages.push({primary:raw.lineIntegral,adjusted:raw.displayLine,gray:raw.radiograph.filter((_,i)=>i%4===0),mask:raw.fieldMask,lung:probe.tracedLung,source:probe.tracedSource});
 }
}finally{await rm(dir,{recursive:true,force:true});}
let common=0;
for(let i=0;i<n;i++)if(stages[1].mask[i]){
 common++;assert.equal(stages[0].mask[i],1);
 assert.equal(stages[0].primary[i],stages[1].primary[i]);
 assert.equal(stages[0].lung[i],stages[1].lung[i]);
 assert.equal(stages[0].source[i],stages[1].source[i]);
 assert.ok(stages[0].lung[i]<=stages[0].source[i]+1e-8);
}
assert.equal(common,99225);

// Continuously intersect projected triangle edges at detector column centres.
// Do not equate the inferior extent of a projection with a visible dome.
function silhouette(name:string){
 const layer=pose.chestLayerNames!.indexOf(name);assert.ok(layer>=0);
 const hi=new Float64Array(width).fill(-Infinity),lo=new Float64Array(width).fill(Infinity);
 const point=(i:number)=>{
  const [x,y,z]=pose.positions.subarray(i,i+3),m=sidCm*10/(sidCm*10-z),u=width/2+x*m;
  return [flip?width-u:u,height/2-y*m];
 };
 for(let i=0;i<pose.layers.length;i++)if(pose.layers[i]===layer){
  const p=[point(i*9),point(i*9+3),point(i*9+6)];
  for(let k=0;k<3;k++){
   const a=p[k],b=p[(k+1)%3];if(a[0]===b[0])continue;
   for(let x=Math.max(0,Math.ceil(Math.min(a[0],b[0])-.5));x<Math.min(width,Math.floor(Math.max(a[0],b[0])-.5)+1);x++){
    const y=a[1]+(b[1]-a[1])*(x+.5-a[0])/(b[0]-a[0]);
    hi[x]=Math.max(hi[x],y);lo[x]=Math.min(lo[x],y);
   }
  }
 }
 return {lo,hi};
}
const sides=['lung_r','lung_l'].map(silhouette);
const round=(x:number)=>Number(x.toFixed(3));
const mean=(a:ArrayLike<number>,x:number,y:number,r:number)=>{
 let total=0;for(let j=y-r;j<=y+r;j++)total+=a[index(x,j)];
 return total/(2*r+1);
};
const lookup=(a:ArrayLike<number>,x:number,y:number)=>a[index(x,y)];
const output=sides.map(({lo,hi},side)=>{
 const cols=Array.from(hi.keys()).filter(x=>hi[x]-lo[x]>80);
 const low=cols[0],high=cols.at(-1)!;
 const tip=hi.reduce((k,v,x)=>v>hi[k]?x:k,0);
 // Express columns from lateral to medial on each side.
 const far=side===0?low:high,near=side===0?high:low;
 const columns=[.20,.30,.40,.50,.60,.70,.80].map(t=>Math.round(far+(near-far)*t));
 return {side:side===0?'patient right':'patient left',tip:{x:tip+.5,y:round(hi[tip])},cols:columns.map((x,j)=>{
  const y0=Math.floor(hi[x]),s=stages[0];
  const maxLung=Math.max(...Array.from({length:61},(_,k)=>mean(s.lung,x,y0-75+k,2)));
  assert.ok(maxLung>15);
  const pathThresholdRows=[.1,.25,.5,.75].map(f=>{
   for(let y=y0;y>y0-76;y--)if(mean(s.lung,x,y,2)>=f*maxLung)return y+.5;
   return null;
  });
  // Search closest to the projected base. Fixed signed contrast bands reject greyscale reversals.
  const edge=(a:ArrayLike<number>,direction:number,r:number)=>{
   let best:{y:number;rise:number}|null=null;
   for(let y=y0-95;y<=y0+4;y++){
    if(!lookup(stages[1].mask,x,y-2*r-1)||!lookup(stages[1].mask,x,y+2*r+1))continue;
    const rise=direction*(mean(a,x,y+r+1,r)-mean(a,x,y-r-1,r));
    if(!best||rise>best.rise)best={y:y+.5,rise};
   }
   assert.ok(best&&best.rise>0);return {y:best.y,rise:round(best.rise)};
  };
  // Pin the search window to the same set of captured samples in both fields.
  assert.ok(lookup(stages[1].mask,x,y0));
  return {lateralToMedial:(j+2)/10,x:x+.5,boundary:round(hi[x]),maxLung:round(maxLung),pathThresholdRows,
   windows:[2,4].map(r=>({radius:r,fields:stages.map(v=>({source:edge(v.source,-1,r),lung:edge(v.lung,-1,r),primary:edge(v.primary,1,r),adjusted:edge(v.adjusted,1,r),gray:edge(v.gray,1,r)}))}))};
 })};
});
// Guard the conclusion stated in the accompanying exact-fixture report.
for(const side of output)for(const column of side.cols)for(const band of column.windows){
 const full=band.fields[0];
 assert.equal(full.source.y,full.lung.y);
 for(const key of ['primary','adjusted','gray'] as const)
  assert.ok(Math.abs(full[key].y-full.source.y)<=2, JSON.stringify({side:side.side,x:column.x,radius:band.radius,key,full}));
}
const json=JSON.stringify({pose:{width,height,sidCm,flip,fields:[full,tight]},projector:sha(Buffer.from(source)),common,output},null,2);
if(process.argv[2])await writeFile(process.argv[2],json+'\n');else console.log(json);
