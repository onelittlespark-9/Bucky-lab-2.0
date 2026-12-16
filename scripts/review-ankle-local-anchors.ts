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
const smooth=(t:number)=>{const a=Math.max(0,Math.min(1,t));return a*a*(3-2*a)};
type Profile={radius:number;footHold:boolean};
function bump(p:V,c:V,r:V){
 const q=sub(p,c).map((x,i)=>x/r[i]) as V,d=dot(q,q);
 return smooth(1-d);
}
const weight=(p:V,profile?:Profile)=>{
 const base=smooth(.5+dot(sub(p,h.pivot),h.distalDirection)/80);
 if(!profile)return base;
 const R=profile.radius;
 const fixed=bump(p,anchors.fibula,[R,1.35*R,1.2*R]);
 const heel=profile.footHold?bump(p,anchors.calcaneus,[31,34,38]):0;
 const talus=profile.footHold?bump(p,anchors.talus,[25,23,29]):0;
 // The moving anchors guard the existing foot weight only where the
 // local fibula change would otherwise pull the blend away from them.
 const moving=1-(1-heel)*(1-talus);
 return base*(1-fixed*(1-moving));
};
function localMap(p:V,angle:number,profile?:Profile,layer?:number):V{
 const v=sub(p,h.pivot),t=layer===undefined?weight(p,profile):h.distalLayers.includes(layer)?1:0,a=angle*rad*t,c=Math.cos(a),s=Math.sin(a);
 const k=cross(axis,v),d=dot(axis,v)*(1-c);
 return v.map((x,i)=>h.pivot[i]+c*x+s*k[i]+axis[i]*d) as V;
}
const eps=.0001;
function partial(p:V,f:(q:V)=>number){
 return ([0,1,2] as const).map(i=>{const lo=[...p] as V,hi=[...p] as V;
  lo[i]-=eps;hi[i]+=eps;return (f(hi)-f(lo))/(2*eps)}) as V;
}
function finiteJacobian(p:V,a:number,profile?:Profile){
 const rows=([0,1,2] as const).map(i=>partial(p,q=>localMap(q,a,profile)[i]));
 return dot(rows[0],cross(rows[1],rows[2]));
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

function centre(name:string,tipMm?:number):V{
 const layer=reg.bones.indexOf(name);
 const points=bone.filter(i=>raw.layers[Math.floor(i/9)]===layer).map(i=>point(raw.positions,i));
 const min=Math.min(...points.map(p=>p[1]));
 const q=tipMm===undefined?points:points.filter(p=>p[1]<min+tipMm);
 assert.ok(q.length>50);
 return [0,1,2].map(i=>q.reduce((sum,p)=>sum+p[i],0)/q.length) as V;
}
const anchors={fibula:centre('ta2-1427.l',20),calcaneus:centre('ta2-1468.l'),talus:centre('ta2-1448.l')};
const firstTissue=raw.layers.findIndex(l=>l>=raw.boneCount);
assert.ok(firstTissue>=0&&raw.layers.subarray(firstTissue).every(l=>l>=raw.boneCount));
const internal=unique(model.positions,model.layers,firstTissue*9,raw.positions.length,false);
const skin=unique(model.positions,model.layers,raw.positions.length,model.positions.length,false);
const tissue=[...internal,...skin];
const poses=[-35,-30,-25,-20,-15,-14,0,20,21,25,30,40,50,60];
function coefficients(profile?:Profile){
 return Float64Array.from(tissue,i=>{
  const p=point(model.positions,i);
  return dot(partial(p,q=>weight(q,profile)),cross(axis,sub(p,h.pivot)));
 });
}
function run(angle:number,coefficient:Float64Array,profile?:Profile){
 const live=poseRegionalMesh(model,'Ankle','AP',0,0,0,angle,h.distalLayers,h.pivot,h.axis,h.distalDirection);
 let posed=live;
 if(profile&&angle){
  const positions=new Float32Array(model.positions.length);
  for(let i=0;i<positions.length;i+=3){
   const layer=model.layers[Math.floor(i/9)];
   positions.set(localMap(point(model.positions,i),angle,profile,layer<model.boneCount?layer:undefined),i);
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
 let disagreement=0,inside=0,worst:V=point(model.positions,tissue[0]),min=Infinity,skinMin=Infinity,skinInverted=0,internalInverted=0;
 for(const i of bone){
  const [x,y,z]=point(posed.positions,i);
  const ax=checkX(x,y+.00012,z+.00031),ay=checkY(y,x+.00019,z-.00023);
  if(ax!==ay)disagreement++;
  if(ax&&ay)inside++;
  if(!ax&&!ay){const name=reg.bones[raw.layers[Math.floor(i/9)]];escaped[name]=(escaped[name]??0)+1;}
 }
 for(let j=0;j<tissue.length;j++){
  const p=point(model.positions,tissue[j]),det=1+angle*rad*coefficient[j];
  if(det<min){min=det;worst=p;}
  if(j>=internal.length){skinMin=Math.min(skinMin,det);if(det<=0)skinInverted++;}
  else if(det<=0)internalInverted++;
 }
 assert.ok(Math.abs(finiteJacobian(worst,angle,profile)-min)<1e-5);
 return {angle,inside,disagreement,escaped,minDet:min,skinMin,skinInverted,internalInverted};
}
const base=coefficients();
const out=poses.map(a=>run(a,base));
const trials=[{radius:30,footHold:false},...([22,30,38].map(radius=>({radius,footHold:true})))].map(profile=>{const c=coefficients(profile);return {profile,poses:poses.map(a=>run(a,c,profile))};});
assert.ok(out.find(q=>q.angle===0)!.inside===bone.length);
assert.equal(out.find(q=>q.angle===60)!.escaped['ta2-1427.l'],90);
assert.ok(out.every(q=>q.skinInverted===0));
const widest=trials.at(-1)!.poses.find(q=>q.angle===60)!;
assert.equal(widest.inside,bone.length);
assert.ok(widest.skinInverted+widest.internalInverted>0,'Containment alone must not qualify this fit');
console.log(JSON.stringify({anchors,boneSamples:bone.length,skinSamples:skin.length,internalSamples:internal.length,poses:out,trials},null,2));
