import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {decodePackedElbow,poseElbow,poseElbowWithEnvelope,ELBOW_RECEPTOR_OFFSET_MM,type ElbowModel,type ElbowSettings,type PosedElbow} from '../src/core/mesh-elbow';
import {buildSoftTissueEnvelope} from '../src/core/soft-tissue-envelope';
import {renderRoomSurface} from '../src/core/room-surface-projection';

const bytes=readFileSync('public/anatomy/regional/elbow-left.bin');
assert.equal(createHash('sha256').update(bytes).digest('hex'),'00d3f4f2332878849fd6dc8e5ee2b880ff16b4f14462994bfbb26b724fd706a6');
const model=decodePackedElbow(new Uint8Array(bytes).buffer);
const neutral:ElbowSettings={view:'AP',flexion:0,rotation:0,patientX:0,patientY:0,kVp:57,mAs:3,field:{x:0,y:0,width:300,height:240}};
const rest=poseElbow(model,neutral);
const pivot=model.medial.map((v,i)=>(v+model.lateral[i])/2);
const layer=Math.max(...rest.layers)+1;
function trial(seedLayers:number):ElbowModel{
 const skin=buildSoftTissueEnvelope(rest.positions,rest.layers,5,undefined,{interpolatedLimbBoneLayers:seedLayers});
 const triangles=model.triangles.slice();
 const toSource=(i:number):[number,number,number]=>[pivot[0]-skin[i+1]/1000,pivot[1]+skin[i]/1000,pivot[2]+(skin[i+2]-ELBOW_RECEPTOR_OFFSET_MM)/1000];
 for(let i=0;i<skin.length;i+=9)triangles.push({bone:layer,tissue:'muscle',points:[toSource(i),toSource(i+3),toSource(i+6)]});
 return {...model,triangles};
}

function split(p:PosedElbow,l:number){
 const out:number[]=[];
 for(let i=0;i<p.layers.length;i++)if(p.layers[i]===l)out.push(...p.positions.subarray(i*9,i*9+9));
 return Float32Array.from(out);
}
function topology(p:Float32Array){
 const ids=new Map<string,number>(),edges=new Map<string,[number,number]>(),parent:number[]=[];
 const root=(a:number):number=>parent[a]===a?a:parent[a]=root(parent[a]);
 const vertex=(i:number)=>{
  const k=p.subarray(i,i+3).join(',');
  let a=ids.get(k);if(a===undefined){a=ids.size;ids.set(k,a);parent.push(a);}
  return a;
 };
 let repeatedFaces=0,volume=0;
 for(let i=0;i<p.length;i+=9){
  const a=vertex(i),b=vertex(i+3),c=vertex(i+6);
  if(a===b||b===c||a===c)repeatedFaces++;
  const [ax,ay,az,bx,by,bz,cx,cy,cz]=p.subarray(i,i+9);
  volume+=ax*(by*cz-bz*cy)+ay*(bz*cx-bx*cz)+az*(bx*cy-by*cx);
  for(const [u,v] of [[a,b],[b,c],[c,a]]){
   const k=Math.min(u,v)+','+Math.max(u,v);let e=edges.get(k);if(!e){e=[0,0];edges.set(k,e);}
   e[0]++;e[1]+=u<v?1:-1;
   parent[root(u)]=root(v);
  }
 }
 return {faces:p.length/9,components:new Set(parent.map((_,i)=>root(i))).size,repeatedFaces,nonPaired:[...edges.values()].filter(([n,d])=>n!==2||d!==0).length,volumeMm3:Math.round(volume/6)};
}

function rays(mesh:Float32Array,axis:1|2){
 const u=axis===2?1:2,v=axis,cell=(x:number)=>Math.floor(x/8);
 const bins=new Map<string,number[]>();
 for(let i=0;i<mesh.length;i+=9){
  const ys=[mesh[i+u],mesh[i+3+u],mesh[i+6+u]],xs=[mesh[i],mesh[i+3],mesh[i+6]];
  for(let a=cell(Math.min(...xs));a<=cell(Math.max(...xs));a++)for(let b=cell(Math.min(...ys));b<=cell(Math.max(...ys));b++){
   const k=a+','+b,items=bins.get(k);if(items)items.push(i);else bins.set(k,[i]);
  }
 }
 return (x:number,b:number,z:number)=>{
  // Tiny deterministic jitter avoids classifying a shared projected edge twice.
  x+=.000013;b+=.000019;
  const t:number[]=[];
  for(const i of bins.get(cell(x)+','+cell(b))??[]){
   const ax=mesh[i],ay=mesh[i+u],ax1=mesh[i+3]-ax,ay1=mesh[i+3+u]-ay,ax2=mesh[i+6]-ax,ay2=mesh[i+6+u]-ay;
   const det=ax1*ay2-ay1*ax2;if(Math.abs(det)<1e-11)continue;
   const k=((x-ax)*ay2-(b-ay)*ax2)/det,j=(ax1*(b-ay)-ay1*(x-ax))/det;
   if(k<0||j<0||k+j>1)continue;
   const z0=mesh[i+v],depth=z0+k*(mesh[i+3+v]-z0)+j*(mesh[i+6+v]-z0);
   if(depth>z+.00005)t.push(depth);
  }
  t.sort((a,b)=>a-b);
  return t.filter((a,i)=>!i||a-t[i-1]>.00005).length%2===1;
 };
}

function score(old:Float32Array,newer:Float32Array,source:PosedElbow){
 const z0=rays(old,2),y0=rays(old,1),z1=rays(newer,2),y1=rays(newer,1);
 const s={bone:{sites:0,oldOutside:0,newOutside:0,newLoss:0,recovered:0,ambiguous:0},muscle:{sites:0,oldOutside:0,newOutside:0,newLoss:0,recovered:0,ambiguous:0}};
 const checked=new Set<string>();
 for(let i=0;i<source.layers.length;i++)for(let j=i*9;j<i*9+9;j+=3){
  const [x,y,z]=source.positions.subarray(j,j+3),g=source.layers[i]<3?'bone':'muscle',k=[g,x,y,z].join(',');
  if(checked.has(k))continue;checked.add(k);
  const a=z0(x,y,z),b=y0(x,z,y),c=z1(x,y,z),d=y1(x,z,y),h=s[g];
  h.sites++;
  if(!a&&!b)h.oldOutside++;
  if(!c&&!d)h.newOutside++;
  if(a&&b&&!c&&!d)h.newLoss++;
  if(!a&&!b&&c&&d)h.recovered++;
  if(a!==b||c!==d)h.ambiguous++;
 }
 return s;
}

function contour(shell:Float32Array){
 const g={sidMm:1100,sourceDistanceMm:1100,detectorWidthMm:300,detectorHeightMm:240,beam:'vertical' as const,tubeAngleDeg:0,field:{x:0,y:0,width:100,height:100}};
 const im=renderRoomSurface({positions:shell,colours:new Float32Array(shell.length).fill(.7),kind:'triangles'},g,1,0,true);
 const first=new Int16Array(im.width).fill(-1),last=first.slice();
 for(let x=0;x<im.width;x++)for(let y=0;y<im.height;y++)if(im.data[(y*im.width+x)*4+3]){
  if(first[x]<0)first[x]=y;
  last[x]=y;
 }
 // A fixed detector crop omits the vertical ends; this is sampled edge
 // variation at 1 mm, not a measurement against a person's real skin.
 const samples=[];
 for(const a of [first,last])for(let i=41;i<259;i++)
  if(Math.min(a[i-1],a[i],a[i+1])>=0)samples.push(Math.abs(a[i-1]-2*a[i]+a[i+1]));
 return {count:samples.length,meanSecondDifference:+(samples.reduce((a,b)=>a+b,0)/samples.length).toFixed(4)};
}
const trials=[[3,trial(3)],[30,trial(30)]] as const;
for(const [view,flexion] of [['AP',0],['AP',30],['Lateral',60],['Lateral',90],['Lateral',110],['Lateral',130]] as const){
 const settings={...neutral,view,flexion},old=split(poseElbowWithEnvelope(model,settings),layer);
 const source=poseElbow(model,settings);
 for(const [seedLayers,alt] of trials){
  const newer=split(poseElbow(alt,settings),layer);
  const report=score(old,newer,source);
  if(flexion===130)assert.ok(report.bone.newLoss>0&&report.muscle.newLoss>0,'Revalidate the integrated source before changing this checkpoint');
  if(flexion===0){
   assert.equal(topology(newer).nonPaired,0);
   assert.equal(report.bone.sites,5484);
   assert.equal(report.muscle.sites,12354);
  }
  console.log(JSON.stringify({view,flexion,seedLayers,...(flexion===0?{oldTopology:topology(old),trialTopology:topology(newer)}:{}),...(flexion===0||flexion===90?{oldContour:contour(old),trialContour:contour(newer)}:{}),...report}));
 }
}
