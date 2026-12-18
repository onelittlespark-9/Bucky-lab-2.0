// Standalone geometric screen; no simulator imports this file.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {decodeRegionalMesh,poseRegionalMesh,withRegionalEnvelope,type RegionalRegistration} from '../src/core/regional-mesh';
import {examiner} from './limb-surface-checks';

type Point=[number,number,number];
const prefix='public/anatomy/regional/knee';
const bin=readFileSync(prefix+'.bin'),json=readFileSync(prefix+'.json');
const hash=(s:Uint8Array)=>createHash('sha256').update(s).digest('hex');
assert.equal(hash(bin),'ba9482acd10c3c484c8624f00567da19336534e7648bddca000b5997b5c2a088');
assert.equal(hash(json),'28c04dbb312062c7021877c60765249068412465d5ead5fc2d67b7e34e8d7966');
const registration=JSON.parse(json.toString()) as RegionalRegistration;
const model=withRegionalEnvelope({...decodeRegionalMesh(Uint8Array.from(bin).buffer),registration});
const {positions,layers,boneCount}=model,skinLayer=model.structures-1;
const skinStart=layers.indexOf(skinLayer)*9;
const h=registration.hinge!,axis=h.axis.map(v=>v/Math.hypot(...h.axis)) as Point,d=h.distalDirection;
const relative=(p:Point)=>p.map((v,j)=>v-h.pivot[j]) as Point;
const dot=(a:Point,b:Point)=>a.reduce((n,v,i)=>n+v*b[i],0);
const cross=([x,y,z]:Point,[u,v,w]:Point):Point=>[y*w-z*v,z*u-x*w,x*v-y*u];
const t=(r:Point)=>Math.max(0,Math.min(1,.5+dot(r,d)/80));
const rad=Math.PI/180;
function coeff(p:Point){
 const r=relative(p),u=t(r);
 return 6*u*(1-u)/80*dot(d,cross(axis,r));
}
function moved(p:Point,deg:number):Point{
 const r=relative(p),u=t(r),q=deg*rad*u*u*(3-2*u),c=Math.cos(q),s=Math.sin(q),k=cross(axis,r),a=dot(axis,r);
 return r.map((v,i)=>h.pivot[i]+v*c+k[i]*s+axis[i]*a*(1-c)) as Point;
}
function numeric(p:Point,angle:number){
 const e=.001;
 const columns=p.map((_,j)=>{
  const a=p.slice() as Point,b=p.slice() as Point;a[j]+=e;b[j]-=e;
  const c=moved(a,angle),d=moved(b,angle);
  return c.map((x,i)=>(x-d[i])/(2*e)) as Point;
 });
 return dot(columns[0],cross(columns[1],columns[2]));
}
const point=(a:Float32Array,i:number):Point=>[a[i],a[i+1],a[i+2]];
const names=[...registration.bones,...registration.muscles,'shared skin'];
const vertices=new Map<string,number>(),byLayer=new Map<number,{coefficient:number,point:Point,kind:string}>();
for(let i=0;i<positions.length;i+=9){
 const layer=layers[i/9],p=[0,3,6].map(j=>point(positions,i+j));
 for(let j=0;j<3;j++)vertices.set(layer+':'+p[j].join(','),i+j);
 if(layer<boneCount)continue;
 const avg=(indices:number[])=>p[0].map((_,k)=>indices.reduce((s,j)=>s+p[j][k],0)/indices.length) as Point;
 const pts=[...p,avg([0,1]),avg([1,2]),avg([2,0]),avg([0,1,2])];
 for(let k=0;k<pts.length;k++){
  const c=coeff(pts[k]);
  if(c<(byLayer.get(layer)?.coefficient??0))byLayer.set(layer,{coefficient:c,point:pts[k],kind:k<3?'vertex':k<6?'midpoint':'centroid'});
 }
}
for(const item of byLayer.values())for(const deg of [0,25,60,90,110]){
 assert.ok(Math.abs(numeric(item.point,deg)-(1+deg*rad*item.coefficient))<1e-6);
}
const critical=Array.from(byLayer,([layer,w])=>({layer,name:names[layer],angle:-1/(w.coefficient*rad),point:w.point,kind:w.kind})).sort((a,b)=>a.angle-b.angle);
console.log(JSON.stringify({earliestSkin:critical.find(x=>x.layer===skinLayer),earliestInternal:critical.filter(x=>x.layer!==skinLayer).slice(0,6)}));
const pose=(deg:number)=>poseRegionalMesh(model,'Knee','AP',0,0,0,deg,h.distalLayers,h.pivot,h.axis,h.distalDirection).positions;
// Full unique bone vertex set per layer. Reject ambiguous disagreement instead
// of counting it as escape; offset two different transverse coordinate pairs.
const bones=Array.from(vertices.values()).filter(i=>layers[Math.floor(i/9)]<boneCount);
const outside=(posed:Float32Array)=>{
 const shell=posed.subarray(skinStart),swapped=shell.slice();
 for(let i=0;i<swapped.length;i+=3){swapped[i]=shell[i+2];swapped[i+2]=shell[i];}
 const rayX=examiner(shell),rayZ=examiner(swapped),escaped=new Map<string,number>(),ambiguous=new Set<number>(),outsideIndices=new Set<number>();
 for(const i of bones){
  const [x,y,z]=point(posed,i);
  const a=rayX(x,y+.0001871,z+.0002789),b=rayZ(z,y-.0002113,x+.0003179);
  if(a!==b)ambiguous.add(i);
  if(!a&&!b){const l=names[layers[Math.floor(i/9)]];escaped.set(l,(escaped.get(l)??0)+1);outsideIndices.add(i);}
 }
 return {escaped:Object.fromEntries(escaped),ambiguous,outsideIndices};
};
const baseline=outside(pose(0)),marked=new Set<number>([0,25,60,90,110]);
for(const x of [critical[0],critical.find(x=>x.layer===skinLayer)!])for(const d of [-1,0,1])marked.add(Math.floor(x.angle)+d);
const earliest=new Map<string,number>();
const results=[];
for(let degree=0;degree<=110;degree++){
 const q=outside(pose(degree)),fresh:Record<string,number>={};
 for(const i of q.outsideIndices)if(!baseline.outsideIndices.has(i)&&!baseline.ambiguous.has(i)){
  const name=names[layers[Math.floor(i/9)]];
  fresh[name]=(fresh[name]??0)+1;
  if(!earliest.has(name)){earliest.set(name,degree);marked.add(degree);if(degree>0)marked.add(degree-1);console.log(JSON.stringify({firstEscape:{name,degree,neutral:point(positions,i)}}));}
 }
 results.push({degree,outside:q.escaped,newlyOutside:fresh,ambiguous:q.ambiguous.size});
}
console.log(JSON.stringify({uniqueBoneVertices:bones.length,firstNewlyOutside:Object.fromEntries(earliest),poses:results.filter(r=>marked.has(r.degree))}));
const out=process.env.KNEE_FLEXION_AUDIT_DIR;
if(out){
 mkdirSync(out,{recursive:true});
 if(process.env.KNEE_FINE_SCREEN){marked.clear();for(let i=0;i<=10;i++)marked.add(42+i/10);}
 const points=Array.from(marked).filter(n=>n>=0&&n<=110).sort((a,b)=>a-b);
 writeFileSync(out+'/manifest.json',JSON.stringify({points,boneCount,skinLayer,names}));
 writeFileSync(out+'/layers.bin',Buffer.from(layers.buffer,layers.byteOffset,layers.byteLength));
 for(const deg of points){
  const p=pose(deg);
  writeFileSync(out+'/'+deg+'.bin',Buffer.from(p.buffer,p.byteOffset,p.byteLength));
 }
}
