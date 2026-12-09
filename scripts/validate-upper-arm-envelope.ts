import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {decodeRegionalMesh,atlasTorsoDisplay,poseRegionalMesh,withRegionalEnvelope,type RegionalRegistration} from '../src/core/regional-mesh';
import {projectElbow,type ElbowModel,type ElbowSettings} from '../src/core/mesh-elbow';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';
import {regionalDetectorCm} from '../src/core/detector-workspace';

const root='public/anatomy';
const source=JSON.parse(await readFile(root+'/radregistry-source/index.json','utf8')) as {nodes:Record<string,{ta2:string}>;adjacency:Record<string,string[]>};
const verifiedBones={
 Shoulder:'71435b304aaba0e642a379e8067461388292b68551fab048b98733f2ffc70045',
 Humerus:'1e9f82c9953b84f608b17bd6960ee8ca1498662492da846455550e797ea32060',
};

function checkSurface(shell:Float32Array){
 const faces=shell.length/9;
 assert.ok(faces<240000,'Upper-arm skin should stay within the triangle budget');
 const vertices=new Map<string,number>(),iOf=(i:number)=>{
  const key=[shell[i],shell[i+1],shell[i+2]].join(',');
  const id=vertices.get(key)??vertices.size;vertices.set(key,id);return id;
 };
 const ids=new Uint32Array(shell.length/3);
 for(let i=0;i<ids.length;i++)ids[i]=iOf(i*3);
 const parents=Uint32Array.from({length:vertices.size},(_,i)=>i),root=(i:number)=>{
  while(i!==parents[i]){parents[i]=parents[parents[i]];i=parents[i];}return i;
 };
 let volume=0;
 const edges=new Map<number,{pairs:number,winding:number}>();
 for(let i=0;i<faces;i++){
  const [a,b,c]=ids.subarray(i*3,i*3+3);
  assert.ok(a!==b&&b!==c&&c!==a,'Degenerate exterior face');
  const [ax,ay,az,bx,by,bz,cx,cy,cz]=shell.subarray(i*9,i*9+9);
  volume+=ax*(by*cz-bz*cy)+ay*(bz*cx-bx*cz)+az*(bx*cy-by*cx);
  for(const [u,v] of [[a,b],[b,c],[c,a]]){
   const k=Math.min(u,v)*vertices.size+Math.max(u,v),e=edges.get(k)??{pairs:0,winding:0};
   e.pairs++;e.winding+=u<v?1:-1;edges.set(k,e);parents[root(u)]=root(v);
  }
 }
 assert.ok(volume>0&&[...edges.values()].every(e=>e.pairs===2&&e.winding===0),'Exterior must be a closed, outward facing surface');
 assert.equal(new Set(parents.map((_,i)=>root(i))).size,1,'No floating skin islands');
}

function apRays(mesh:Float32Array){
 const cell=(v:number)=>Math.floor(v/8),bins=new Map<string,number[]>();
 for(let i=0;i<mesh.length;i+=9){
  const [ax,ay,,bx,by,,cx,cy]=mesh.subarray(i,i+9);
  for(let x=cell(Math.min(ax,bx,cx));x<=cell(Math.max(ax,bx,cx));x++)for(let y=cell(Math.min(ay,by,cy));y<=cell(Math.max(ay,by,cy));y++){
   const k=x+','+y,q=bins.get(k);if(q)q.push(i);else bins.set(k,[i]);
  }
 }
 return (x:number,y:number)=>{
  const depths:number[]=[];
  for(const i of bins.get(cell(x)+','+cell(y))??[]){
   const [ax,ay,az,bx,by,bz,cx,cy,cz]=mesh.subarray(i,i+9);
   const u=bx-ax,v=by-ay,r=cx-ax,s=cy-ay,d=u*s-v*r;
   if(Math.abs(d)<1e-10)continue;
   const p=((x-ax)*s-(y-ay)*r)/d,q=(u*(y-ay)-v*(x-ax))/d;
   if(p>=0&&q>=0&&p+q<=1)depths.push(az+p*(bz-az)+q*(cz-az));
  }
  return depths;
 };
}

const dummy:ElbowModel={triangles:[],medial:[0,0,0],lateral:[1,0,0]};
for(const region of ['Shoulder','Humerus'] as const){
 const basePath=root+'/regional/'+region.toLowerCase(),bytes=await readFile(basePath+'.bin');
 const registration=JSON.parse(await readFile(basePath+'.json','utf8')) as RegionalRegistration;
 const raw=decodeRegionalMesh(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength) as ArrayBuffer);
 const local=new Set(registration.bones.map(n=>source.nodes[n].ta2));
 for(const n of registration.connective??[])
  assert.ok(source.adjacency[source.nodes[n].ta2].some(k=>local.has(k)),'Unrelated connective anatomy in upper-arm pack: '+n);
 assert.ok(registration.connective?.includes('ta2-x-articular-capsule-of-glenohumeral-joint.l'));
 if(region==='Humerus'){
  assert.ok(registration.connective?.includes('ta2-x-articular-capsule-of-elbow-joint.l'));
  assert.ok(!registration.connective?.includes('ta2-x-articular-capsule-of-radiocarpal-joint.l'));
  for(const n of ['ta2-2484.l','ta2-2497.l','ta2-2508.l'])assert.ok(registration.muscles.includes(n),'Missing registered forearm support: '+n);
 }
 const lastBone=raw.layers.findIndex(l=>l>=raw.boneCount);
 assert.equal(createHash('sha256').update(bytes.subarray(16,16+40*lastBone)).digest('hex'),verifiedBones[region]);
 const mesh=withRegionalEnvelope({...raw,registration}),shell=mesh.positions.subarray(raw.positions.length);
 assert.deepEqual(mesh.positions.subarray(0,raw.positions.length),raw.positions,'Envelope reconstruction cannot move source tissue');
 checkSurface(shell);
 const rays=apRays(shell);
 let covered=0,tested=0;
 for(let at=0;at<lastBone*9;at+=81){
  const [x,y,z]=raw.positions.subarray(at,at+3);
  const depths=rays(x+.00039771,y+.00021973);
  tested++;
  if(depths.filter(p=>p>z).length%2)covered++;
 }
 assert.equal(covered,tested,region+' skin must enclose all sampled source bone points');
 if(region==='Humerus'){
  for(const y of [-349.23,-310.23,-270.23]){
   const paths=rays(45.37,y).sort((a,b)=>a-b);
   let depth=0;for(let i=0;i+1<paths.length;i+=2)depth+=paths[i+1]-paths[i];
   assert.ok(depth>32,'Proximal forearm needs more than a thin skin over bone');
   assert.deepEqual(rays(-29.63,y),[],'Do not add a tissue bridge between the arm and trunk');
  }
 }
 for(const p of RADIOGRAPHIC_POSITIONS.filter(p=>p.region===region)){
  const [width,height]=regionalDetectorCm(p).map(v=>v*10),field={x:0,y:0,width,height};
  const settings:ElbowSettings={view:'AP',rotation:0,flexion:0,patientX:0,patientY:0,kVp:p.exposure.kVp,mAs:p.exposure.mAs,sidCm:p.exposure.sidCm,tubeAngleDeg:p.tubeAngleDeg,field};
  const a=poseRegionalMesh(mesh,region,p.projection,0,0,0),b=poseRegionalMesh(mesh,region,p.projection,0,18,0);
  assert.ok([0,raw.positions.length].every(i=>Math.abs(b.positions[i]-a.positions[i]-18)<.001));
  const surface=atlasTorsoDisplay(a,mesh.registration!,true,1),internal=atlasTorsoDisplay(a,mesh.registration!,true,0);
  assert.equal(surface.positions.length,0,'Opaque skin is an exterior view');
  assert.ok(internal.positions.length>0,'Learning view must still expose the registered skeleton');
  const first=projectElbow(dummy,settings,a,{width,height}),moved=projectElbow(dummy,settings,b,{width,height});
  assert.deepEqual(first.fieldMask,moved.fieldMask);
  assert.ok(first.lineIntegral.filter((v,i)=>Math.abs(v-moved.lineIntegral[i])>.12).length>500,p.id+' image not following shared patient motion');
 }
 console.log(region,shell.length/9,'closed triangles and',covered+'/'+tested,'sampled bone points contained');
}
await import('./validate-upper-arm-detector-support');
