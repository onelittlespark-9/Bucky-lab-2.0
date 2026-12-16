import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {decodeRegionalMesh,poseRegionalMesh,withRegionalEnvelope,type RegionalRegistration} from '../src/core/regional-mesh';
import {buildSoftTissueEnvelope} from '../src/core/soft-tissue-envelope';
import {projectElbow} from '../src/core/mesh-elbow';
import {regionalDetectorCm,regionalStartingPatientY} from '../src/core/detector-workspace';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';
import {seatFootOnTable} from '../src/core/mesh-table-support';
import {surfaceTopology} from './pelvis-shared-candidate';

const region='Foot' as const;
const raw=Uint8Array.from(await readFile('public/anatomy/regional/foot.bin'));
const registration=JSON.parse(await readFile('public/anatomy/regional/foot.json','utf8')) as RegionalRegistration;
const complete={...decodeRegionalMesh(raw.buffer),registration};
const newCalfNames=['ta2-2658.l','ta2-2659.l','ta2-2660.l'];
const removed=new Set(newCalfNames.map(name=>registration.bones.length+registration.muscles.indexOf(name)));
assert.equal(removed.size,3);
assert.ok([...removed].every(layer=>layer>=complete.boneCount));
const removedFaces=complete.layers.filter(l=>removed.has(l)).length;
assert.equal(removedFaces,4936,'Retain the full three source muscle meshes');
const positions=new Float32Array(complete.positions.length-removedFaces*9);
const layers=new Uint16Array(complete.layers.length-removedFaces);
let out=0;
for(let i=0;i<complete.layers.length;i++){
 const l=complete.layers[i];
 if(removed.has(l))continue;
 positions.set(complete.positions.subarray(i*9,i*9+9),out*9);
 layers[out++]=l-[...removed].filter(r=>r<l).length;
}
const priorRegistration={...registration,footLegacyGridMin:undefined,muscles:registration.muscles.filter(n=>!newCalfNames.includes(n))};
const mesh={...complete,positions,layers,structures:complete.structures-removed.size,registration:priorRegistration};
assert.equal(registration.region,region);
const updated=withRegionalEnvelope(mesh);
assert.deepEqual(updated.positions.subarray(0,mesh.positions.length),mesh.positions);
assert.deepEqual(updated.layers.subarray(0,mesh.layers.length),mesh.layers);
const legacySkin=buildSoftTissueEnvelope(mesh.positions,mesh.layers,3);
const baseline={...updated,positions:Float32Array.from([...mesh.positions,...legacySkin]),layers:Uint16Array.from([...mesh.layers,...new Uint16Array(legacySkin.length/9).fill(mesh.structures)])};
const firstTissue=mesh.layers.findIndex(l=>l>=mesh.boneCount);
const preset=RADIOGRAPHIC_POSITIONS.find(p=>p.id==='foot-dp')!;
const [w,h]=regionalDetectorCm(preset);
const detector={width:w*10,height:h*10},sidCm=preset.exposure.sidCm,sid=sidCm*10;
const initialY=regionalStartingPatientY(region);
assert.equal(initialY,0);
const logOnly=process.argv.includes('--measure-only');
const dummy={triangles:[],medial:[0,0,0] as [number,number,number],lateral:[1,0,0] as [number,number,number]};

function limits(tris:Float32Array){
 const lo=new Float64Array(191).fill(Infinity),hi=new Float64Array(191).fill(-Infinity);
 for(let i=0;i<tris.length;i+=9)for(const [a,b] of [[i,i+3],[i+3,i+6],[i+6,i]]){
  const y0=tris[a+1]+95,y1=tris[b+1]+95;
  if(y0===y1)continue;
  for(let y=Math.max(0,Math.ceil(Math.min(y0,y1)));y<=Math.min(190,Math.floor(Math.max(y0,y1)));y++){
   const x=tris[a]+(tris[b]-tris[a])*(y-y0)/(y1-y0);
   lo[y]=Math.min(lo[y],x);hi[y]=Math.max(hi[y],x);
  }
 }
 assert.ok(hi.every(Number.isFinite)&&lo.every(Number.isFinite));
 return {lo,hi};
}
function silhouette(tris:Float32Array){
 const {lo,hi}=limits(tris);
 const ripple=(row:Float64Array)=>Array.from(row.subarray(1,-1),(x,i)=>Math.abs(row[i]+row[i+2]-2*x));
 const list=[...ripple(lo),...ripple(hi)].sort((a,b)=>a-b);
 return {lo,hi,p95:list[Math.floor(.95*list.length)],area:hi.reduce((sum,x,i)=>sum+x-lo[i],0)};
}
function examiner(shell:Float32Array){
 const bin=(v:number)=>Math.floor(v/7),table=new Map<string,number[]>();
 for(let i=0;i<shell.length;i+=9){
  const q=[shell[i+1],shell[i+4],shell[i+7]],r=[shell[i+2],shell[i+5],shell[i+8]];
  for(let y=bin(Math.min(...q));y<=bin(Math.max(...q));y++)for(let z=bin(Math.min(...r));z<=bin(Math.max(...r));z++){
   const key=y+','+z;let bucket=table.get(key);if(!bucket){bucket=[];table.set(key,bucket);}bucket.push(i);
  }
 }
 return (x:number,y:number,z:number)=>{
  let hits=0;
  for(const i of table.get(bin(y)+','+bin(z))??[]){
   const ax=shell[i],ay=shell[i+1],az=shell[i+2],uy=shell[i+4]-ay,uz=shell[i+5]-az,vy=shell[i+7]-ay,vz=shell[i+8]-az;
   const d=uy*vz-uz*vy;if(Math.abs(d)<1e-9)continue;
   const u=((y-ay)*vz-(z-az)*vy)/d,v=(uy*(z-az)-uz*(y-ay))/d;
   if(u>=0&&v>=0&&u+v<=1&&ax+(shell[i+3]-ax)*u+(shell[i+6]-ax)*v>x)hits++;
  }
  return hits%2===1;
 };
}
// Sample anatomically fixed rows in the unposed foot pack. Compare the
// same smoother surface with and without the proximal repair.
assert.ok(Number.isFinite(registration.footAnkleZ));
const smoothOnly=buildSoftTissueEnvelope(mesh.positions,mesh.layers,3,undefined,{interpolatedLimbBoneLayers:mesh.boneCount,footAnkleZ:Infinity});
const skin=updated.positions.subarray(mesh.positions.length);
const insideSmooth=examiner(smoothOnly),insideFinal=examiner(skin);
let calfAdded=0,calfRemoved=0,toeGapSamples=0;
for(let z=-35;z<460;z+=2.71)for(let y=-120;y<114;y+=2.67){
 const rows=Array.from({length:46},(_,i)=>{
  const x=-58+i*2.69;
  return [insideSmooth(x,y,z),insideFinal(x,y,z)] as const;
 });
 for(let i=0;i<rows.length;i++){
  const [a,b]=rows[i];
  if(z<registration.footAnkleZ!+72)assert.equal(b,a,'Proximal closure may not change any foot or ankle paths');
  if(b&&!a)calfAdded++;
  if(!b&&a)calfRemoved++;
  if(y>65&&z<-12&&z>-29&&!b&&rows.slice(0,i).some(r=>r[1])&&rows.slice(i+1).some(r=>r[1]))toeGapSamples++;
 }
}
assert.ok(calfAdded>1000&&calfAdded<5000&&calfRemoved<20,'Bound the proximal repair');
assert.ok(toeGapSamples>60,'Do not fill the real remaining toe air gaps');
console.log({ankleZ:registration.footAnkleZ,calfAdded,calfRemoved,toeGapSamples});
const target=registration.bones.flatMap((name,i)=>!['ta2-1397.l','ta2-1427.l'].includes(name)?[i]:[]);
assert.equal(target.length,27);
const bands=[[45,120],[-45,45],[-120,-45]] as const;
for(const [view,rotation,x,y] of [['DP',0,0,0],['Oblique',0,0,0],['Lateral',0,0,0],['DP',15,0,0]] as const){
 const a=poseRegionalMesh(baseline,region,view,rotation,x,y);
 const b=poseRegionalMesh(updated,region,view,rotation,x,y+initialY),sa=a.positions.subarray(mesh.positions.length),sb=b.positions.subarray(mesh.positions.length);
 const first=silhouette(sa),second=silhouette(Float32Array.from(sb,(v,i)=>i%3===1?v-initialY:v));
 const deltas=Array.from(first.hi,(v,i)=>Math.max(Math.abs(v-second.hi[i]),Math.abs(first.lo[i]-second.lo[i]))).sort((a,b)=>a-b);
 const inside=(p:ReturnType<typeof poseRegionalMesh>,s:Float32Array,atY:number)=>{
  const ray=examiner(s),counts=Array.from({length:4},()=>({total:0,inside:0}));
  const box=[Infinity,Infinity,-Infinity,-Infinity];let clipped=0,behind=0,minSkin=Infinity,minFullSkin=Infinity;
  for(let i=2;i<s.length;i+=3){minFullSkin=Math.min(minFullSkin,s[i]);if(Math.abs(s[i-1])<=detector.height/2)minSkin=Math.min(minSkin,s[i]);}
  for(let j=0;j<firstTissue*9;j+=3){
   const X=p.positions[j],Y=p.positions[j+1],Z=p.positions[j+2],layer=p.layers[Math.floor(j/9)];
   const band=bands.findIndex(([start,end])=>Y-atY>=start&&Y-atY<end);
   const all=counts[band<0?3:band];all.total++;all.inside+=Number(ray(X,Y+.0001319,Z+.0002379));
   if(!target.includes(layer))continue;
   const m=sid/(sid-Z),sx=detector.width/2+X*m,sy=detector.height/2-Y*m;
   box[0]=Math.min(box[0],sx);box[1]=Math.min(box[1],sy);box[2]=Math.max(box[2],sx);box[3]=Math.max(box[3],sy);
   clipped+=Number(sx<0||sx>=detector.width||sy<0||sy>=detector.height);behind+=Number(Z<0);
  }
  return {counts,box,clipped,behind,minSkin,minFullSkin};
 };
 const A=inside(a,sa,y),B=inside(b,sb,y+initialY);
 const movement=deltas[Math.floor(.95*deltas.length)],shift=b.positions[2]-a.positions[2];
 console.log(JSON.stringify({view,rotation,p95:[first.p95,second.p95],areaRatio:second.area/first.area,shift,displacement95:movement,A,B}));
 if(logOnly)continue;
 assert.ok(second.p95<first.p95*.25&&second.area/first.area>.92&&second.area/first.area<1.04);
 assert.ok(movement<9&&Math.abs(shift)<5);
 assert.deepEqual(B.counts,A.counts);
 assert.ok(B.counts.reduce((sum,b)=>sum+b.inside,0)>150000);
 assert.equal(B.clipped,0,'Heel and all labelled toes stay on the detector');
 assert.equal(B.behind,0);
 assert.ok(B.minFullSkin>=.25);
 for(let i=0;i<firstTissue*9;i++)assert.ok(Math.abs(b.positions[i]-a.positions[i]-(i%3===2?shift:0))<.00015);
 const settings={view:'AP' as const,rotation,flexion:0,patientX:x,patientY:y,kVp:preset.exposure.kVp,mAs:preset.exposure.mAs,sidCm,field:{x:0,y:0,...detector}};
 const before=projectElbow(dummy,settings,a,detector),after=projectElbow(dummy,settings,b,detector);
 assert.deepEqual(before.fieldMask,after.fieldMask);
 assert.ok(after.lineIntegral.filter(v=>v>.15).length>5000);
 assert.ok(after.lineIntegral.some((v,i)=>Math.abs(v-before.lineIntegral[i])>.15));
}
if(!logOnly){
 const topology=surfaceTopology(skin);
 assert.equal(topology.components,1);
 assert.ok(topology.triangles<180000);
 console.log('Closed foot topology',topology);
}

// Comparison against the same pack with precisely the three native calf
// muscles removed. No clinical reference or unrelated geometry is inferred.
const restored=withRegionalEnvelope(complete),restoredSkin=restored.positions.subarray(complete.positions.length);
assert.deepEqual(restored.positions.subarray(0,complete.positions.length),complete.positions);
assert.deepEqual(restored.layers.subarray(0,complete.layers.length),complete.layers);
assert.deepEqual(complete.positions.subarray(0,firstTissue*9),mesh.positions.subarray(0,firstTissue*9));
const restoredInside=examiner(restoredSkin);
const addedByBand=[0,0,0,0],removedByBand=[0,0,0,0],beforeByBand=[0,0,0,0];
let distalDisagreement=0;
for(let z=-35.71;z<478;z+=3.59)for(let y=-135.19;y<115;y+=3.77)for(let x=-61.23;x<66;x+=3.61){
 const old=insideFinal(x,y,z),next=restoredInside(x,y,z);
 if(z<80){if(old!==next)distalDisagreement++;continue;}
 const band=z<150?0:z<220?1:z<360?2:3;
 beforeByBand[band]+=Number(old);addedByBand[band]+=Number(!old&&next);removedByBand[band]+=Number(old&&!next);
}
const restoredTopology=surfaceTopology(restoredSkin);
console.log({distalDisagreement,addedByBand,removedByBand,beforeByBand,restoredTopology});
if(!logOnly){
 assert.equal(distalDisagreement,0,'Keep the toe, heel and distal ankle surface on the prior sampling lattice');
 assert.ok(addedByBand[2]>2000&&addedByBand[3]>2000,'Restore calf tissue in the original deficient source bands');
 assert.ok(removedByBand.reduce((a,b)=>a+b)<80,'Do not remove a substantial previously enveloped volume');
 assert.equal(restoredTopology.components,1);
 assert.ok(restoredTopology.triangles<200000);
}

const insideNative=[...removed].map(layer=>{
 // Probe one source layer at a time so overlaps are not treated as air.
 const count=complete.layers.filter(l=>l===layer).length,triangles=new Float32Array(count*9);
 let j=0;
 for(let i=0;i<complete.layers.length;i++)if(complete.layers[i]===layer){
  triangles.set(complete.positions.subarray(i*9,i*9+9),j);j+=9;
 }
 return examiner(triangles);
});
let nativeWitnesses=0,nativeCovered=0;
for(let z=220.25;z<365;z+=4.17)for(let y=-131.39;y<-45;y+=3.98)for(let x=-57.56;x<48;x+=4.21){
 if(insideFinal(x,y,z)||!insideNative.some(inside=>inside(x,y,z)))continue;
 nativeWitnesses++;nativeCovered+=Number(restoredInside(x,y,z));
}
console.log({nativeWitnesses,nativeCovered});
if(!logOnly){
 assert.ok(nativeWitnesses>6500,'Previous air must correspond to unrepresented native tissue');
 assert.equal(nativeCovered,nativeWitnesses,'The new envelope must cover the native witness tissue');
}

const acquisition=[];
for(const [view,rotation] of [['DP',0],['Oblique',0],['Lateral',0],['Lateral',25]] as const){
 const geometry={beam:'vertical' as const,detectorWidthMm:detector.width,detectorHeightMm:detector.height};
 const before=seatFootOnTable(poseRegionalMesh(updated,region,view,rotation,0,0),geometry).pose;
 const after=seatFootOnTable(poseRegionalMesh(restored,region,view,rotation,0,0),geometry).pose;
 let clipped=0;
 for(let i=0;i<firstTissue*9;i+=3){
  if(!target.includes(after.layers[Math.floor(i/9)]))continue;
  const [x,y,z]=after.positions.subarray(i,i+3),m=sid/(sid-z);
  clipped+=Number(Math.abs(x*m)>=detector.width/2||Math.abs(y*m)>=detector.height/2||z<0);
 }
 // At the deliberately malrotated witness, compare the apertures and
 // attenuation rather than treating clipping as a positioning success.
 if(rotation===0)assert.equal(clipped,0);
 const settings={view:'AP' as const,rotation,flexion:0,patientX:0,patientY:0,kVp:preset.exposure.kVp,mAs:preset.exposure.mAs,sidCm,
 field:{x:0,y:0,...detector},detector:{grid:false,seed:1,quantumNoise:false}};
 const a=projectElbow(dummy,settings,before,detector),b=projectElbow(dummy,settings,after,detector);
 assert.deepEqual(a.fieldMask,b.fieldMask);
 const changed=b.lineIntegral.reduce((n,v,i)=>n+Number(Math.abs(v-a.lineIntegral[i])>.01),0);
 assert.ok(changed>100,"Shared calf geometry must change the measured exposure");
 acquisition.push({view,rotation,clipped,changed});
}
console.log({acquisition});
