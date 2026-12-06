import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {decodeRegionalMesh,poseRegionalMesh,withRegionalEnvelope,type RegionalMesh,type RegionalRegistration} from '../src/core/regional-mesh';
import {buildSoftTissueEnvelope} from '../src/core/soft-tissue-envelope';
import {projectElbow} from '../src/core/mesh-elbow';
import {regionalDetectorCm,regionalStartingPatientY} from '../src/core/detector-workspace';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';
import {surfaceTopology} from './pelvis-shared-candidate';

const region='Tibia/fibula' as const;
const raw=Uint8Array.from(await readFile('public/anatomy/regional/tibia-fibula.bin'));
const registration=JSON.parse(await readFile('public/anatomy/regional/tibia-fibula.json','utf8')) as RegionalRegistration;
const mesh={...decodeRegionalMesh(raw.buffer),registration};
assert.equal(registration.region,region);
const updated=withRegionalEnvelope(mesh);
assert.deepEqual(updated.positions.subarray(0,mesh.positions.length),mesh.positions);
assert.deepEqual(updated.layers.subarray(0,mesh.layers.length),mesh.layers);
const legacySkin=buildSoftTissueEnvelope(mesh.positions,mesh.layers,6);
const baseline={...updated,positions:Float32Array.from([...mesh.positions,...legacySkin]),layers:Uint16Array.from([...mesh.layers,...new Uint16Array(legacySkin.length/9).fill(mesh.structures)])};
const firstTissue=mesh.layers.findIndex(l=>l>=mesh.boneCount);
const preset=RADIOGRAPHIC_POSITIONS.find(p=>p.id==='tibfib-lateral')!;
const [w,h]=regionalDetectorCm(preset);
const detector={width:w*10,height:h*10},sidCm=preset.exposure.sidCm,sid=sidCm*10;
const initialY=regionalStartingPatientY(region);
const logOnly=process.argv.includes('--measure-only');
const dummy={triangles:[],medial:[0,0,0] as [number,number,number],lateral:[1,0,0] as [number,number,number]};

function limits(tris:Float32Array){
 const lo=new Float64Array(361).fill(Infinity),hi=new Float64Array(361).fill(-Infinity);
 for(let i=0;i<tris.length;i+=9)for(const [a,b] of [[i,i+3],[i+3,i+6],[i+6,i]]){
  const y0=tris[a+1]+180,y1=tris[b+1]+180;
  if(y0===y1)continue;
  for(let y=Math.max(0,Math.ceil(Math.min(y0,y1)));y<=Math.min(360,Math.floor(Math.max(y0,y1)));y++){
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
const target=registration.bones.flatMap((name,i)=>['ta2-1397.l','ta2-1427.l'].includes(name)?[i]:[]);
assert.equal(target.length,2);
const bands=[[100,185],[-120,100],[-205,-120]] as const;
for(const [view,rotation,x,y] of [['AP',0,0,0],['Lateral',0,0,0],['AP',15,10,-4],['Lateral',-15,-10,4]] as const){
 // For the old support rule the Ankle region has the same rigid frame
 // calculation. Override the image region so both use the long-leg transfer.
 const a={...poseRegionalMesh(baseline,'Ankle',view,rotation,x,y),radiographRegion:region};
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
 console.log(JSON.stringify({view,rotation,p95:[first.p95,second.p95],areaRatio:second.area/first.area,shift:b.positions[2]-a.positions[2],displacement95:deltas[Math.floor(.95*deltas.length)],A,B}));
 if(logOnly)continue;
 assert.deepEqual(A.counts.map(n=>n.total),B.counts.map(n=>n.total));
 assert.ok(B.counts.every(n=>n.total>10000&&n.inside===n.total),'All source bone sample vertices must remain inside the skin');
 assert.ok(second.p95<first.p95*.18&&second.area/first.area>.95&&second.area/first.area<1.03);
 assert.ok(deltas[Math.floor(.95*deltas.length)]<6,'Avoid reshaping the entire long-bone silhouette');
 assert.equal(B.clipped,0,'Retain both ends of the tibia and fibula');
 assert.equal(B.behind,0);
 assert.ok(B.minFullSkin>=.24,'The full skin must stay in front of the detector');
 const margin=Math.min(B.box[0],B.box[1],detector.width-B.box[2],detector.height-B.box[3]);
 assert.ok(margin>2,'Projected joint ends need a margin in the tested acquisitions');
 const z=b.positions[2]-a.positions[2];
 for(let i=0;i<firstTissue*9;i++){
  const expected=i%3===1?initialY:i%3===2?z:0;
  assert.ok(Math.abs(b.positions[i]-a.positions[i]-expected)<.00015,'All existing bone geometry must retain the same relative pose');
 }
 const settings={view:'AP' as const,rotation,flexion:0,patientX:x,patientY:y,kVp:preset.exposure.kVp,mAs:preset.exposure.mAs,sidCm,
  field:{x:0,y:0,...detector},detector:{grid:false,seed:2,scatterStrength:.08}};
 const prior=projectElbow(dummy,settings,a,detector),next=projectElbow(dummy,{...settings,patientY:y+initialY},b,detector);
 assert.deepEqual(prior.fieldMask,next.fieldMask);
 assert.ok(next.lineIntegral.filter(v=>v>.15).length>20000);
 assert.ok(next.lineIntegral.some((v,i)=>Math.abs(v-prior.lineIntegral[i])>.15),'New geometry must change actual attenuation');
}

if(!logOnly){
 const topology=surfaceTopology(updated.positions.subarray(mesh.positions.length));
 assert.equal(topology.components,1);
 assert.ok(topology.triangles<80000,'Bound the replacement surface for the room renderer');
 console.log('Closed long lower-leg topology',topology);
}
