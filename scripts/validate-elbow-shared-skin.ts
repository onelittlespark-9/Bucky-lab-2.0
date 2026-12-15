import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {decodePackedElbow,elbowEnvelopeDisplay,poseElbowWithEnvelope,projectElbow,type ElbowSettings} from '../src/core/mesh-elbow';
import {elbowDetectorRotationLimits,ELBOW_PLANE_CLEARANCE_MM} from '../src/core/elbow-detector-clearance';
import {surfaceTopology} from './pelvis-shared-candidate';

const bytes=await readFile('public/anatomy/regional/elbow-left.bin');
assert.equal(createHash('sha256').update(bytes).digest('hex'),'00d3f4f2332878849fd6dc8e5ee2b880ff16b4f14462994bfbb26b724fd706a6');
const model=decodePackedElbow(Uint8Array.from(bytes).buffer);
const field={x:0,y:0,width:300,height:240};
type Sample=[number,number,number];

function rayIndex(vertices:Float32Array,sid=Infinity){
 const bin=(v:number)=>Math.floor(v/8),bins=new Map<string,number[]>();
 const at=(i:number):Sample=>{
  const [x,y,z]=vertices.subarray(i,i+3),m=Number.isFinite(sid)?sid/(sid-z):1;
  return [x*m,y*m,z];
 };
 for(let i=0;i<vertices.length;i+=9){
  const [a,b,c]=[at(i),at(i+3),at(i+6)];
  for(let x=bin(Math.min(a[0],b[0],c[0]));x<=bin(Math.max(a[0],b[0],c[0]));x++)
   for(let y=bin(Math.min(a[1],b[1],c[1]));y<=bin(Math.max(a[1],b[1],c[1]));y++){
    const k=x+','+y,q=bins.get(k);if(q)q.push(i);else bins.set(k,[i]);
   }
 }
 return (x:number,y:number)=>{
  const depths:number[]=[];
  for(const i of bins.get(bin(x)+','+bin(y))??[]){
   const [a,b,c]=[at(i),at(i+3),at(i+6)];
   const u=b[0]-a[0],v=b[1]-a[1],r=c[0]-a[0],s=c[1]-a[1],d=u*s-v*r;
   if(Math.abs(d)<1e-10)continue;
   const p=((x-a[0])*s-(y-a[1])*r)/d,q=(u*(y-a[1])-v*(x-a[0]))/d;
   if(p<0||q<0||p+q>1)continue;
   depths.push(Number.isFinite(sid)?sid-1/((1-p-q)/(sid-a[2])+p/(sid-b[2])+q/(sid-c[2])):a[2]+p*(b[2]-a[2])+q*(c[2]-a[2]));
  }
  return depths.sort((a,b)=>a-b);
 };
}
const chord=(zs:number[])=>zs.reduce((sum,z,i)=>i%2?sum+z-zs[i-1]:sum,0);
const p95=(a:number[])=>a.sort((x,y)=>x-y)[Math.floor(a.length*.95)];
function surfaceVolume(v:Float32Array){
 let sum=0;
 for(let i=0;i<v.length;i+=9){
  const [a,b,c,d,e,f,g,h,j]=v.subarray(i,i+9);
  sum+=(a*(e*j-f*h)+b*(f*g-d*j)+c*(d*h-e*g))/6;
 }
 return sum;
}
function refContainment(source:Float32Array,skin:Float32Array){
 const ray=rayIndex(skin),counts={bone:[0,0],tissue:[0,0]};
 for(let tri=0;tri<model.triangles.length;tri+=7){
  const counter=model.triangles[tri].tissue?counts.tissue:counts.bone;
  for(let j=0;j<9;j+=3){
   const [x,y,z]=source.subarray(tri*9+j,tri*9+j+3);
   const depths=ray(x+.00039771,y+.00021973);
   counter[0]++;
   if(depths.filter(p=>p>z).length%2||depths.some(p=>Math.abs(p-z)<.05))counter[1]++;
  }
 }
 return counts;
}

for(const [view,flexion,rotation] of [['AP',0,0],['AP',100,0],['Lateral',30,0],['Lateral',60,0],['Lateral',90,0],['Lateral',90,17],['Lateral',95,0],['Lateral',100,0]] as const){
 const s:ElbowSettings={view,flexion,rotation,patientX:0,patientY:0,kVp:58,mAs:3,sidCm:110,field,detector:{grid:false,seed:1}};
 const raw=poseElbowWithEnvelope(model,s),present=poseElbowWithEnvelope(model,s,'interpolated');
 const a=elbowEnvelopeDisplay(raw,1).skin.positions,b=elbowEnvelopeDisplay(present,1).skin.positions;
 const topology=surfaceTopology(b);
 assert.equal(topology.triangles,44068);
 assert.equal(topology.components,1);
 assert.ok(topology.triangles<50000);
 assert.deepEqual(raw.positions.subarray(0,model.triangles.length*9),present.positions.subarray(0,model.triangles.length*9));
 const aCount=refContainment(raw.positions,a),bCount=refContainment(present.positions,b);
 assert.equal(bCount.bone[1],bCount.bone[0]);
 assert.equal(bCount.tissue[1],bCount.tissue[0]);
 assert.ok(Math.abs(topology.volumeMm3/surfaceVolume(a)-1)<.04);
 const aRay=rayIndex(a,1100),bRay=rayIndex(b,1100),changes=[];
 let opened=0,closed=0,odd=0;
 for(let y=-119.47;y<120;y+=3)for(let x=-149.47;x<150;x+=3){
  const pa=aRay(x,y),pb=bRay(x,y),c1=chord(pa),c2=chord(pb);
  if(pb.length%2)odd++;
  if(c1>10&&c2>10)changes.push(Math.abs(c1-c2));
  if(c1<.1&&c2>8)closed++;
  if(c2<.1&&c1>8)opened++;
 }
 const first=projectElbow(model,s,raw),second=projectElbow(model,s,present);
 assert.deepEqual(first.fieldMask,second.fieldMask);
 assert.equal(odd,0,'Matched projected skin paths must close');
 assert.ok(p95(changes)<(view==='AP'&&flexion===100?12:8),'Limit source chord changes, not just total area: '+view+' '+flexion+'° '+p95(changes));
 assert.ok(closed<25,'Do not bridge the old air paths across the field');
 const l1=first.lineIntegral.reduce((sum,x,i)=>sum+Math.abs(x-second.lineIntegral[i]),0)/first.lineIntegral.length;
 assert.ok(l1>0&&l1<.04);
 const closest=present.positions.reduce((z,v,i)=>i%3===2?Math.min(z,v):z,Infinity);
 assert.ok(closest>=ELBOW_PLANE_CLEARANCE_MM);
 console.log({view,flexion,rotation,topology,aCount,bCount,p95Chord:p95(changes),closed,opened,odd,l1,closest,limits:elbowDetectorRotationLimits(poseElbowWithEnvelope(model,{...s,rotation:0},'interpolated'))});
}
