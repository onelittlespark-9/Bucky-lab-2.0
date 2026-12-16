// Offline only. Compare the production elbow's local volume map and a
// same-anchor alternative on the exact registered geometry, not on a proxy arm.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {decodePackedElbow,elbowEnvelopeDisplay,elbowPhysicalPoint,hingePoint,poseElbowWithEnvelope,ELBOW_RECEPTOR_OFFSET_MM,type ElbowSettings} from '../src/core/mesh-elbow';

type V=[number,number,number];
const sub=(a:V,b:V):V=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(a:V,b:V):V=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a:V,b:V)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const [asset,out]=process.argv.slice(2);
assert.ok(asset&&out,'Usage: review-elbow-blend.ts elbow-left.bin output-dir');
const pack=await readFile(asset);
assert.equal(createHash('sha256').update(pack).digest('hex'),'00d3f4f2332878849fd6dc8e5ee2b880ff16b4f14462994bfbb26b724fd706a6');
const model=decodePackedElbow(Uint8Array.from(pack).buffer);
const pivot=model.medial.map((v,i)=>(v+model.lateral[i])/2) as V;
const delta=sub(model.lateral,model.medial);
const axis=delta.map(v=>v/Math.hypot(...delta)) as V;
const base:ElbowSettings={view:'AP',flexion:0,rotation:0,patientX:0,patientY:0,kVp:58,mAs:3,sidCm:110,field:{x:0,y:0,width:300,height:240}};
const raw=elbowEnvelopeDisplay(poseElbowWithEnvelope(model,base),1).skin.positions;
const shell:V[]=[];
for(let j=0;j<raw.length;j+=3)shell.push([pivot[0]-raw[j+1]/1000,pivot[1]+raw[j]/1000,pivot[2]+(raw[j+2]-ELBOW_RECEPTOR_OFFSET_MM)/1000]);
const muscle=model.triangles.filter(t=>t.tissue).flatMap(t=>t.points);
const controls=model.triangles.filter(t=>!t.tissue).flatMap(t=>t.points.map(p=>({p,bone:t.bone})));
function samples(tris:V[]){
 const unique=new Map<string,V>();
 for(let i=0;i<tris.length;i+=3){
  const [a,b,c]=tris.slice(i,i+3);
  const mean=(x:V,y:V,z:V,w:number)=>x.map((v,j)=>(v+y[j]+w*z[j])/(2+w)) as V;
  for(const p of [a,b,c,mean(a,b,c,0),mean(b,c,a,0),mean(c,a,b,0),mean(a,b,c,1)])unique.set(p.join(','),p);
 }
 return [...unique.values()];
}
const weight=(p:V)=>Math.min(1,Math.max(0,(pivot[1]+.055-p[1])/.11));
// Integrate a trapezoidal slope (linear easing over each terminal 15%).
// Clamp to the same two rigid transforms; do not widen the anchored band.
const edge=.15,peak=1/(1-edge);
function blend(w:number,trial:boolean):[number,number]{
 if(!trial)return [w*w*(3-2*w),6*w*(1-w)];
 const u=Math.min(w,1-w);
 const n=u<edge?peak*u*u/(2*edge):peak*(u-edge/2);
 return [w<.5?n:1-n,peak*Math.min(1,u/edge)];
}
function candidate(p:V,s:ElbowSettings,bone=0,tissue=true):V{
 const w=weight(p);
 if(!tissue||w===0||w===1||!s.flexion)return elbowPhysicalPoint(model,s,p,bone,tissue);
 const v=sub(hingePoint(p,model.medial,model.lateral,s.flexion*blend(w,true)[0]),pivot);
 const angle=(s.rotation+(s.view==='Lateral'?90:0))*Math.PI/180,cs=Math.cos(angle),sn=Math.sin(angle);
 return [v[1]*1000+s.patientX,-(v[0]*cs-v[2]*sn)*1000-s.patientY,(v[0]*sn+v[2]*cs)*1000+ELBOW_RECEPTOR_OFFSET_MM];
}
const jac=(p:V,flex:number,trial:boolean)=>1+flex*Math.PI/180*blend(weight(p),trial)[1]/.11*cross(axis,sub(p,pivot))[1];
function numeric(p:V,s:ElbowSettings,trial:boolean,h=1e-6,bone=0,tissue=true){
 const f=(q:V)=>trial?candidate(q,s,bone,tissue):elbowPhysicalPoint(model,s,q,bone,tissue);
 const d=(i:number)=>{
  const a=[...p] as V,b=[...p] as V;a[i]+=h;b[i]-=h;
  return sub(f(a),f(b)).map(v=>v/(2000*h)) as V;
 };
 return dot(d(0),cross(d(1),d(2)));
}
for(const [w,want] of [[0,0],[.5,.5],[1,1]])assert.equal(blend(w,true)[0],want);
const group={skin:samples(shell),muscle:samples(muscle)};
await mkdir(out,{recursive:true});
const report=[];
for(const flex of [0,80,90,91,92,93,94,95,100,115,130]){
 const s:ElbowSettings={...base,view:'Lateral',flexion:flex};
 const row:Record<string,unknown>={flex};
 for(const trial of [false,true]){
  let error=0,anchors=0;
  for(const [name,ps] of Object.entries(group)){
   let min=Infinity,negative=0,nearZero=0;
   for(let i=0;i<ps.length;i++){
    const p=ps[i],w=weight(p),j=jac(p,flex,trial);
    min=Math.min(min,j);if(j< -1e-6)negative++;if(Math.abs(j)<=1e-6)nearZero++;
    if((w===0||w===1)&&trial){assert.deepEqual(candidate(p,s),elbowPhysicalPoint(model,s,p,0,true));anchors++;}
    // Check the analytic value against the independent implementation at
    // transition and rigid samples, not solely where the answer is identity.
    if((i%11===0&&w>0&&w<1)||(i%211===0&&(w===0||w===1))){
     const n=numeric(p,s,trial);
     error=Math.max(error,Math.abs(n-j));
    }
   }
   row[(trial?'trial_':'current_')+name]={count:ps.length,min,negative,nearZero};
  }
  assert.ok(error<.0002,`Analytic/finite-difference mismatch: ${error}`);
  row[trial?'trial_fd_max':'current_fd_max']=error;
  if(trial)row.rigid_anchors=anchors;
 }
 for(let i=0;i<controls.length;i+=169){const {p,bone}=controls[i];assert.deepEqual(candidate(p,s,bone,false),elbowPhysicalPoint(model,s,p,bone));assert.ok(Math.abs(numeric(p,s,false,1e-6,bone,false)-1)<1e-7);}
 const poses={current:elbowEnvelopeDisplay(poseElbowWithEnvelope(model,s),1).skin.positions,trial:Float32Array.from(shell.flatMap(p=>candidate(p,s)))};
 if(!flex)assert.deepEqual(poses.trial,poses.current);
 for(const [name,positions] of Object.entries(poses))await writeFile(join(out,`${name}-${flex}.f32`),Buffer.from(positions.buffer));
 report.push(row);
}
await writeFile(join(out,'jacobians.json'),JSON.stringify(report,null,2)+'\n');
