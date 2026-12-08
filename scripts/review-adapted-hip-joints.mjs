// Offline native source screening only. No application asset, pose, or gate is changed.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {Vector3,Mesh,Triangle,Ray} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';

const root='public/anatomy/radregistry-source/';
const bytes=await readFile(root+'bones.glb');
const hash=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
assert.equal(hash,'13b0531c0cb0a0fe964a596e100c12d5c5949031','Import pinned anatomy first');
const indexBytes=await readFile(root+'index.json');
assert.equal(createHash('sha1').update('blob '+indexBytes.length+'\0').update(indexBytes).digest('hex'),'0dd567ae92268daa59fb232b07467de93e9011d4');
const {landmarks}=JSON.parse(indexBytes);
await MeshoptDecoder.ready;
const gltf=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
gltf.scene.updateMatrixWorld(true);
const key=p=>p.toArray().map(n=>n.toFixed(4)).join(',');
const mean=points=>points.reduce((t,p)=>t.add(p),new Vector3()).divideScalar(points.length);
const q=(a,f)=>[...a].sort((x,y)=>x-y)[Math.min(a.length-1,Math.ceil(f*a.length)-1)];
async function mesh(number,side){
 const id=`ta2-${number}.${side}`, i=gltf.parser.json.nodes.findIndex(n=>n.name===id);
 assert.ok(i>=0,id);
 const node=await gltf.parser.getDependency('node',i),vertices=new Map(),triangles=[],edges=new Map();
 node.traverse(o=>{
  if(!(o instanceof Mesh))return;
  const p=o.geometry.getAttribute('position'),ix=o.geometry.getIndex();
  const points=Array.from({length:p.count},(_,j)=>{
   const v=new Vector3().fromBufferAttribute(p,j).applyMatrix4(o.matrixWorld).multiplyScalar(1000),k=key(v);
   if(!vertices.has(k))vertices.set(k,v);
   return vertices.get(k);
  });
  for(let j=0;j<(ix?.count??p.count);j+=3){
   const [a,b,c]=[0,1,2].map(k=>points[ix?ix.getX(j+k):j+k]);
   if(a===b||b===c||c===a)continue;
   triangles.push(new Triangle(a,b,c));
   for(const [s,t] of [[a,b],[b,c],[c,a]]){
    const e=[key(s),key(t)].sort().join('/');
    edges.set(e,(edges.get(e)??0)+1);
   }
  }
 });
 assert.ok(vertices.size>100,id);
 return {id,points:[...vertices.values()],triangles,openEdges:[...edges.values()].filter(n=>n!==2).length};
}

// Centred algebraic sphere, solved with partial-pivot elimination. Radius and
// fully withheld spatial bands are checked radially in native millimetres.
function sphere(points){
 const avg=mean(points),m=Array.from({length:4},()=>Array(5).fill(0));
 for(const p of points){
  const u=p.clone().sub(avg),row=[2*u.x,2*u.y,2*u.z,1],out=u.lengthSq();
  for(let i=0;i<4;i++)for(let j=0;j<5;j++)m[i][j]+=row[i]*(j===4?out:row[j]);
 }
 for(let i=0;i<4;i++){
  let pivot=i;
  for(let j=i+1;j<4;j++)if(Math.abs(m[j][i])>Math.abs(m[pivot][i]))pivot=j;
  [m[i],m[pivot]]=[m[pivot],m[i]];
  const norm=m[i][i];assert.ok(Math.abs(norm)>1e-8,'Singular femoral head fit');
  for(let k=i;k<5;k++)m[i][k]/=norm;
  for(let j=0;j<4;j++)if(j!==i){const f=m[j][i];for(let k=i;k<5;k++)m[j][k]-=f*m[i][k];}
 }
 const offset=new Vector3(m[0][4],m[1][4],m[2][4]);
 return {centre:offset.clone().add(avg),radius:Math.sqrt(m[3][4]+offset.lengthSq())};
}
function head(points,side){
 const crop=y=>points.filter(p=>p.y>=y&&Math.abs(p.x)<108);
 const pool=crop(845),ref=sphere(pool);
 assert.ok(pool.length>300&&ref.radius>20&&ref.radius<28,side);
 const maxCropDrift=Math.max(...[841,850,854].map(y=>sphere(crop(y)).centre.distanceTo(ref.centre)));
 const holdOut=[-14,-4,5,19].map((hi,i,edges)=>{
  const lo=edges[i-1]??-100;
  const test=p=>p.z>=lo&&p.z<hi,fit=sphere(pool.filter(p=>!test(p))),held=pool.filter(test);
  assert.ok(held.length>40);
  return {n:held.length,centreDrift:fit.centre.distanceTo(ref.centre),p95:q(held.map(p=>Math.abs(p.distanceTo(fit.centre)-fit.radius)),.95)};
 });
 assert.ok(maxCropDrift<1.1&&holdOut.every(b=>b.centreDrift<1.6&&b.p95<4),side+' head fit stability');
 return {...ref,maxCropDrift,holdOut};
}
function tibialFrame(points,y){
 const cap=points.filter(p=>p.y>=y),u=cap.map(p=>Math.abs(p.x));
 const a=mean(cap.filter(p=>Math.abs(p.x)<Math.min(...u)+5));
 const b=mean(cap.filter(p=>Math.abs(p.x)>Math.max(...u)-5));
 return {centre:a.clone().lerp(b,.5),axis:b.sub(a).normalize()};
}
const mm=(p)=>new Vector3(...p).multiplyScalar(1000);
assert.equal(landmarks['1398'].bone,'ta2-1397.l');
assert.equal(landmarks['1409'].bone,'ta2-1397.l');
const a=mm(landmarks['1398'].p),b=mm(landmarks['1409'].p);
const refKnee={centre:a.clone().lerp(b,.5),axis:b.clone().sub(a).normalize()};
const deg=(a,b)=>a.angleTo(b)*180/Math.PI;
const mir=p=>new Vector3(-p.x,p.y,p.z);
function compare(a,b){
 function scores(from,to,transform){
  return from.map(p=>{const z=transform(p);let near=Infinity;for(const v of to)near=Math.min(near,z.distanceToSquared(v));return Math.sqrt(near);});
 }
 const ab=scores(a,b,mir),ba=scores(b,a,mir),all=[...ab,...ba];
 return {fractionWithin005mm:all.filter(n=>n<.05).length/all.length,medianMm:q(all,.5),maxMm:Math.max(...all)};
}

// For a closed source surface only: multiple deterministic, non-axis-aligned
// rays. Count deeply interior surface samples with unanimous parity, not
// tangent contact. This is a coarse diagnostic, not a collision certificate.
const directions=[[1,.173,.043],[.097,1,.229],[.237,.119,1]].map(v=>new Vector3(...v).normalize());
function deepOverlap(points,socket,centre,angle,axis){
 const rad=angle*Math.PI/180;
 let deep=0,ambiguous=0,maxDeepDistance=0;
 for(const p of points){
  const moved=p.clone().sub(centre).applyAxisAngle(axis,rad).add(centre);
  const closest=new Vector3(),hit=new Vector3();
  let dist=Infinity;
  for(const t of socket.triangles)dist=Math.min(dist,t.closestPointToPoint(moved,closest).distanceTo(moved));
  if(dist<=2)continue;
  const votes=directions.reduce((n,d)=>{
   const ray=new Ray(moved,d),crossings=socket.triangles.flatMap(t=>ray.intersectTriangle(t.a,t.b,t.c,false,hit)?[hit.distanceTo(moved)]:[]).sort((x,y)=>x-y);
   const parity=crossings.filter((x,i)=>i===0||x-crossings[i-1]>.001).length%2;
   return n+parity;
  },0);
  if(votes===3){deep++;maxDeepDistance=Math.max(maxDeepDistance,dist);}
  else if(votes>0)ambiguous++;
 }
 return {angle,deep,ambiguous,maxDeepDistance};
}
const fit={};
for(const s of ['l','r']){
 const [femur,socket,tibia,fibula,patella]=await Promise.all(['1360','1307','1397','1427','1390'].map(n=>mesh(n,s)));
 const h=head(femur.points,s),k=tibialFrame(tibia.points,405);
 const drift=Math.max(...[396,400,410,414].map(y=>tibialFrame(tibia.points,y).centre.distanceTo(k.centre)));
 const angleDrift=Math.max(...[396,400,410,414].map(y=>deg(tibialFrame(tibia.points,y).axis,k.axis)));
 const labelCheck=s==='l'?{centreError:k.centre.distanceTo(refKnee.centre),angleError:deg(k.axis,refKnee.axis)}:null;
 assert.ok(drift<3&&angleDrift<3&&(!labelCheck||labelCheck.centreError<5&&labelCheck.angleError<5));
 const proximal=femur.points.filter(p=>p.y>795);
 // Atlas Y is superior and Z is anterior. With a caudally directed
 // resting limb, -X lifts the upper thigh anteriorly off a supine table.
 const hipSweep=socket.openEdges===0?[0,15,30,45,60,75,90].map(angle=>deepOverlap(proximal,socket,h.centre,angle,new Vector3(-1,0,0))):null;
 // At the knee, orient the fitted axis towards positive world X so increasing
 // flexion moves the distal tibia posteriorly on either side. Test the
 // opposing femoral surface only, without pretending to model patellar motion.
 const proximalTibia=tibia.points.filter(p=>p.y>=390),axis=k.axis.clone().multiplyScalar(Math.sign(k.axis.x));
 const kneeSweep=femur.openEdges===0?[0,15,30,45,50,55,60,75,90,105,120].map(angle=>deepOverlap(proximalTibia,femur,k.centre,angle,axis)):null;
 const labelledKnee90=s==='l'&&femur.openEdges===0?deepOverlap(proximalTibia,femur,refKnee.centre,90,refKnee.axis):null;
 assert.ok(hipSweep&&kneeSweep&&!hipSweep[0].deep&&!kneeSweep[0].deep,'Neutral-pose control must be clear');
 fit[s]={femur,socket,tibia,patella,fibula,h,k,drift,angleDrift,labelCheck,hipSweep,kneeSweep,labelledKnee90,proximalTibia:proximalTibia.length};
}
const reflected=Object.fromEntries(['femur','socket','tibia','patella','fibula'].map(n=>[n,compare(fit.l[n].points,fit.r[n].points)]));
const sides=Object.fromEntries(Object.entries(fit).map(([s,r])=>[s,{
 head:r.h,knee:r.k,kneeCentreDrift:r.drift,kneeAxisDrift:r.angleDrift,kneeLeftLabelCheck:r.labelCheck,
 socket:{vertices:r.socket.points.length,faces:r.socket.triangles.length,nonManifoldOrBoundaryEdges:r.socket.openEdges},
 screeningVertices:r.femur.points.filter(p=>p.y>795).length,hipFixedAxisScreen:r.hipSweep,
 femurNonManifoldOrBoundaryEdges:r.femur.openEdges,kneeScreeningVertices:r.proximalTibia,kneeFixedAxisScreen:r.kneeSweep,kneeLeftLabelledAxis90:r.labelledKnee90,
}]));
console.log(JSON.stringify({status:'offline-not-a-rig',sides,reflected},(_k,x)=>typeof x==='number'?Number(x.toFixed(4)):x,2));
