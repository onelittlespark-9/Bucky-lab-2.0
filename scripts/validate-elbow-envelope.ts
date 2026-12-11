import {readFile} from 'node:fs/promises';
import {decodePackedElbow,poseElbow,poseElbowWithEnvelope,projectElbow,ELBOW_RECEPTOR_OFFSET_MM,type ElbowModel,type PosedElbow,type ElbowSettings} from '../src/core/mesh-elbow';
import {buildSoftTissueEnvelope} from '../src/core/soft-tissue-envelope';
import {surfaceTopology} from './pelvis-shared-candidate';
import assert from 'node:assert/strict';
const m=decodePackedElbow(Uint8Array.from(await readFile('public/anatomy/regional/elbow-left.bin')).buffer);
const n=m.triangles.length*9,w=300,h=240;
// Reproduce the predecessor's grid-faced outer envelope from the same asset
// and articulation. No alternate user-facing renderer is added.
const neutral:ElbowSettings={view:'AP',flexion:0,rotation:0,patientX:0,patientY:0,kVp:60,mAs:3,sidCm:110,field:{x:0,y:0,width:w,height:h}};
const unposed=poseElbow(m,neutral);
const legacyShell=buildSoftTissueEnvelope(unposed.positions,unposed.layers,5);
const pivot=m.medial.map((v,i)=>(v+m.lateral[i])/2);
const triangles=m.triangles.slice(),layer=Math.max(...m.triangles.map(t=>t.bone))+1;
for(let i=0;i<legacyShell.length;i+=9){
 const vertex=(j:number):ElbowModel['medial']=>[pivot[0]-legacyShell[j+1]/1000,pivot[1]+legacyShell[j]/1000,pivot[2]+(legacyShell[j+2]-ELBOW_RECEPTOR_OFFSET_MM)/1000];
 triangles.push({bone:layer,tissue:'muscle',points:[vertex(i),vertex(i+3),vertex(i+6)]});
}
function signedVolume(x:Float32Array){
 let sum=0;
 for(let i=0;i<x.length;i+=9){
  const [a,b,c,d,e,f,g,h,j]=x.subarray(i,i+9);
  sum+=(a*(e*j-f*h)+b*(f*g-d*j)+c*(d*h-e*g))/6;
 }
 return sum;
}
const extract=(m:PosedElbow)=>m.positions.subarray(n);
function contour(p:Float32Array,axis:number){
 const lo=new Float64Array(121).fill(Infinity),hi=new Float64Array(121).fill(-Infinity),other=1-axis;
 for(let i=0;i<p.length;i+=9)for(const [a,b] of [[i,i+3],[i+3,i+6],[i+6,i]]){
  const v=p[a+axis],u=p[b+axis]; if(v===u)continue;
  for(let j=Math.max(-60,Math.ceil(Math.min(v,u)));j<=Math.min(60,Math.floor(Math.max(v,u)));j++){
   const x=p[a+other]+(p[b+other]-p[a+other])*(j-v)/(u-v);
   lo[j+60]=Math.min(lo[j+60],x);hi[j+60]=Math.max(hi[j+60],x);
  }
 }
 const rough=[lo,hi].flatMap(a=>Array.from(a.subarray(1,-1),(x,i)=>Math.abs(a[i]+a[i+2]-2*x))).filter(Number.isFinite).sort((a,b)=>a-b);
 return {p95:rough[Math.floor(rough.length*.95)],rows:hi.filter(Number.isFinite).length};
}
function contained(s:Float32Array,p:PosedElbow){
 const bin=(v:number)=>Math.floor(v/5),table=new Map<string,number[]>();
 for(let i=0;i<s.length;i+=9){
  const ys=[s[i+1],s[i+4],s[i+7]],zs=[s[i+2],s[i+5],s[i+8]];
  for(let y=bin(Math.min(...ys));y<=bin(Math.max(...ys));y++)for(let z=bin(Math.min(...zs));z<=bin(Math.max(...zs));z++){
   const key=y+','+z;let row=table.get(key);if(!row){row=[];table.set(key,row);}row.push(i);
  }
 }
 let inside=0,count=0; const miss=[0,0,0];
 for(let t=0;t<n/9;t++)if(p.layers[t]<3)for(let j=t*9;j<(t+1)*9;j+=3){
  const x=p.positions[j],y=p.positions[j+1]+.000139181,z=p.positions[j+2]+.000371739;
  let hits=0;count++;
  for(const i of table.get(bin(y)+','+bin(z))??[]){
   const ax=s[i],ay=s[i+1],az=s[i+2],uy=s[i+4]-ay,uz=s[i+5]-az,vy=s[i+7]-ay,vz=s[i+8]-az;
   const d=uy*vz-uz*vy;if(Math.abs(d)<1e-9)continue;
   const u=((y-ay)*vz-(z-az)*vy)/d,v=(uy*(z-az)-uz*(y-ay))/d;
   if(u>=0&&v>=0&&u+v<=1&&ax+(s[i+3]-ax)*u+(s[i+6]-ax)*v>x)hits++;
  }
  if(hits%2)inside++;else miss[p.layers[t]]++;
 }
 return {inside,count,miss};
}
for(const [view,flexion,rotation] of [['AP',0,0],['Lateral',60,0],['Lateral',90,0],['Lateral',110,0],['Lateral',90,20],['Lateral',130,0]] as const){
 const s:ElbowSettings={...neutral,view,flexion,rotation,detector:{grid:false,seed:1,quantumNoise:false}};
 const a={...poseElbow({...m,triangles},s),radiographRegion:'Elbow' as const,regionalEnvelopeLayer:layer,boneCount:3};
 const b=poseElbowWithEnvelope(m,s);
 assert.deepEqual(a.positions.subarray(0,n),b.positions.subarray(0,n));assert.deepEqual(a.layers.subarray(0,n/9),b.layers.subarray(0,n/9));
 const p=extract(a),q=extract(b);
 assert.throws(()=>surfaceTopology(p),/manifold/);
 const topology=surfaceTopology(q);
 assert.equal(topology.components,1);
 assert.ok(Math.abs(topology.volumeMm3/signedVolume(p)-1)<.01,'No bulk expansion or reduction');
 const oldProfile=contour(p,0),newProfile=contour(q,0);
 assert.equal(newProfile.rows,oldProfile.rows);
 assert.ok(newProfile.p95<oldProfile.p95*.35,'Longitudinal profile should lose grid steps');
 const before=contained(p,a),after=contained(q,b);
 assert.equal(after.count,32868);assert.ok(after.inside>=before.inside);
 if(flexion<=110)assert.equal(after.inside,after.count);
 else assert.ok(after.inside/after.count>.96,'Retain baseline coverage at extreme flexion');
 const k=projectElbow(m,s,a,{width:w,height:h}),l=projectElbow(m,s,b,{width:w,height:h});
 const rayDiff=k.lineIntegral.filter((x,i)=>Math.abs(x-l.lineIntegral[i])>.01).length;
 assert.deepEqual(k.fieldMask,l.fieldMask);
 assert.ok(rayDiff>10000,'Changing the visible shell must affect the acquired rays');
 console.log({view,flexion,rotation,topology,p95:[oldProfile.p95,newProfile.p95],rayDiff,coverage:[before.inside,after.inside]});
}
