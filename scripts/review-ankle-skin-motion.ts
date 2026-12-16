import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {decodeRegionalMesh,poseRegionalMesh,withRegionalEnvelope,type RegionalRegistration} from '../src/core/regional-mesh';
import {examiner} from './limb-surface-checks';

type V=[number,number,number];
const point=(p:Float32Array,i:number):V=>[p[i],p[i+1],p[i+2]];
const sub=(a:V,b:V):V=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const dot=(a:V,b:V)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a:V,b:V):V=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const root='public/anatomy/regional/ankle',version={
 '.bin':'0d7be4fb3f58323ff7c425b95a61aab600e874f6d5dd677217019d710cf870a9',
 '.json':'41325d88da01423000c197515f30fb71e37d2d137c93f44906fe009922589666',
};
function pinned(extension:keyof typeof version){
 const b=readFileSync(root+extension);
 assert.equal(createHash('sha256').update(b).digest('hex'),version[extension]);
 return b;
}
const bytes=pinned('.bin'),reg=JSON.parse(pinned('.json').toString()) as RegionalRegistration;
const raw=decodeRegionalMesh(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length));
const model=withRegionalEnvelope({...raw,registration:reg}),h=reg.hinge!;
assert.ok(h);
const axis=h.axis.map(x=>x/Math.hypot(...h.axis)) as V;
const rad=Math.PI/180;
const blend=(p:V,shift=0)=>Math.max(0,Math.min(1,.5+(dot(sub(p,h.pivot),h.distalDirection)-shift)/80));
function determinant(p:V,angle:number,shift=0){
 const t=blend(p,shift),spin=cross(axis,sub(p,h.pivot));
 return 1+angle*rad*6*t*(1-t)/80*dot(h.distalDirection,spin);
}
function localMap(p:V,angle:number,shift=0,layer?:number):V{
 const v=sub(p,h.pivot),t=layer===undefined?blend(p,shift):h.distalLayers.includes(layer)?1:0,a=angle*rad*t*t*(3-2*t),c=Math.cos(a),s=Math.sin(a);
 const k=cross(axis,v),d=dot(axis,v)*(1-c);
 return v.map((x,i)=>h.pivot[i]+c*x+s*k[i]+axis[i]*d) as V;
}
function finiteJacobian(p:V,a:number,shift=0){
 const columns=([0,1,2] as const).map(i=>{
  const lo=[...p] as V,hi=[...p] as V,eps=.0001;
  lo[i]-=eps;hi[i]+=eps;
  return sub(localMap(hi,a,shift),localMap(lo,a,shift)).map(x=>x/(2*eps)) as V;
 });
 return dot(columns[0],cross(columns[1],columns[2]));
}
function unique(pts:Float32Array,layers:Uint16Array,start:number,end:number,layerSensitive:boolean){
 const m=new Map<string,number>();
 for(let i=start;i<end;i+=3){
  const layer=layers[Math.floor(i/9)];
  if(layerSensitive&&layer>=raw.boneCount)continue;
  const key=(layerSensitive?layer+':':'')+point(pts,i).join(',');
  if(!m.has(key))m.set(key,i);
 }
 return [...m.values()];
}
const bone=unique(model.positions,model.layers,0,raw.positions.length,true);
const skin=unique(model.positions,model.layers,raw.positions.length,model.positions.length,false);
const poses=[-35,-30,-25,-20,-15,-14,-13,-12,-11,-10,-5,-2,-1,0,1,2,5,10,15,20,21,22,23,24,25,30,35,40,45,50,55,60];
function run(angle:number,shift=0){
 const live=poseRegionalMesh(model,'Ankle','AP',0,0,0,angle,h.distalLayers,h.pivot,h.axis,h.distalDirection);
 let posed=live;
 if(shift&&angle){
  const positions=new Float32Array(model.positions.length);
  for(let i=0;i<positions.length;i+=3){
   const layer=model.layers[Math.floor(i/9)];
   positions.set(localMap(point(model.positions,i),angle,shift,layer<model.boneCount?layer:undefined),i);
  }
  posed=poseRegionalMesh({...model,positions},'Ankle','AP',0,0,0);
  // Verify the source-bone transforms were not changed by the trial;
  // a later common positioning translation does not affect containment.
  const depth=posed.positions[2]-live.positions[2];
  for(const i of bone){
   assert.ok(Math.abs(posed.positions[i]-live.positions[i])<.0001&&Math.abs(posed.positions[i+1]-live.positions[i+1])<.0001);
   assert.ok(Math.abs(posed.positions[i+2]-live.positions[i+2]-depth)<.00015);
  }
 }
 const shell=posed.positions.subarray(raw.positions.length),checkX=examiner(shell);
 const yShell=new Float32Array(shell.length);
 for(let j=0;j<shell.length;j+=3){yShell[j]=shell[j+1];yShell[j+1]=shell[j];yShell[j+2]=shell[j+2];}
 const checkY=examiner(yShell);
 const escaped:Record<string,number>={};
 let disagreement=0,inside=0,worst:V=point(model.positions,skin[0]),min=Infinity,inverted=0;
 for(const i of bone){
  const [x,y,z]=point(posed.positions,i);
  const ax=checkX(x,y+.00012,z+.00031),ay=checkY(y,x+.00019,z-.00023);
  if(ax!==ay)disagreement++;
  if(ax&&ay)inside++;
  if(!ax&&!ay){const name=reg.bones[raw.layers[Math.floor(i/9)]];escaped[name]=(escaped[name]??0)+1;}
 }
 for(const i of skin){
  const p=point(model.positions,i),det=determinant(p,angle,shift);
  if(det<min){min=det;worst=p;}
  if(det<=0)inverted++;
 }
 assert.ok(Math.abs(finiteJacobian(worst,angle,shift)-min)<1e-5);
 return {angle,inside,disagreement,escaped,minDet:min,inverted};
}
const out=poses.map(a=>run(a));
const trials=[8,16,24].map(shift=>({shift,poses:[-35,-15,0,25,60].map(a=>run(a,shift))}));
assert.ok(out.length===poses.length&&bone.length>6000&&skin.length>10000);
const neutral=out.find(q=>q.angle===0)!;
assert.equal(neutral.minDet,1);
assert.equal(neutral.inside,bone.length,'Neutral containment control');
assert.ok(out.every(q=>q.minDet>0&&q.inverted===0),'Sampled baseline local determinant');
assert.equal(out.find(q=>q.angle===60)!.escaped['ta2-1427.l'],90);
assert.ok(trials.every(t=>(t.poses.find(q=>q.angle===60)!.escaped['ta2-1468.l']??0)>0),'Distally shifting the blend must not be treated as a fix');

console.log(JSON.stringify({boneSamples:bone.length,skinSamples:skin.length,poses:out,trials},null,2));
