import assert from 'node:assert/strict';
import type {RegionalMesh} from '../src/core/regional-mesh';

export function replaceSkinWithSolid(model:RegionalMesh,surface:Float32Array):RegionalMesh{
 const reg=model.registration!,skin=reg.materials!.indexOf('envelope');
 assert.ok(skin>=0&&surface.length>0&&surface.length%9===0);
 const innerCount=model.layers.filter(x=>x!==skin).length;
 const layers=new Uint16Array(innerCount+surface.length/9),positions=new Float32Array(layers.length*9);
 for(let i=0,j=0;i<model.layers.length;i++)if(model.layers[i]!==skin){
  layers[j]=model.layers[i];positions.set(model.positions.subarray(i*9,i*9+9),j*9);j++;
 }
 layers.fill(skin,innerCount);
 positions.set(surface,innerCount*9);
 return {...model,layers,positions};
}

export function surfaceTopology(surface:Float32Array){
 const id=new Map<string,number>(),edges=new Map<number,[number,number]>(),parent:number[]=[];
 const ix=(o:number)=>{
  const key=[surface[o],surface[o+1],surface[o+2]].join(',');
  const previous=id.get(key);if(previous!==undefined)return previous;
  const j=id.size;id.set(key,j);parent.push(j);return j;
 };
 const root=(i:number):number=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};
 for(let i=0;i<surface.length;i+=3)ix(i);
 let volume=0;
 for(let i=0;i<surface.length;i+=9){
  const [a,b,c,d,e,f,g,h,j]=surface.subarray(i,i+9);
  volume+=(a*(e*j-f*h)+b*(f*g-d*j)+c*(d*h-e*g))/6;
  const v=[ix(i),ix(i+3),ix(i+6)];
  assert.equal(new Set(v).size,3,'Degenerate surface triangle');
  for(let k=0;k<3;k++){
   const a=v[k],b=v[(k+1)%3],key=Math.min(a,b)*id.size+Math.max(a,b);
   const record=edges.get(key)??[0,0];record[0]++;record[1]+=a<b?1:-1;edges.set(key,record);
   parent[root(a)]=root(b);
  }
 }
 assert.ok(volume>0&&edges.size>0&&[...edges.values()].every(([n,s])=>n===2&&s===0),'Surface must be closed, manifold and consistently outward wound: '+JSON.stringify({volume,triangles:surface.length/9,boundary:[...edges.values()].filter(([n])=>n===1).length,more:[...edges.values()].filter(([n])=>n>2).length,winding:[...edges.values()].filter(([n,s])=>n===2&&s!==0).length}));
 return {triangles:surface.length/9,vertices:id.size,edges:edges.size,components:new Set(parent.map((_,i)=>root(i))).size,volumeMm3:volume};
}

type SimplifyReviewOptions={fair?:boolean;localTopologyLocks?:boolean};
export async function simplifyReviewSurface(surface:Float32Array,targetTriangles=240000,toleranceMm=.35,protectTopology=false,
 {fair=true,localTopologyLocks=false}:SimplifyReviewOptions={}){

 const tool='three/addons/libs/meshopt_simplifier.module.js';
 const {MeshoptSimplifier}=await import(tool) as {MeshoptSimplifier:{
  ready:Promise<void>;generatePositionRemap(p:Float32Array,stride:number):Uint32Array;
  simplify(indices:Uint32Array,vertices:Float32Array,stride:number,target:number,error:number,flags:string[]):[Uint32Array,number];
  simplifyWithAttributes(indices:Uint32Array,vertices:Float32Array,stride:number,attributes:Float32Array,attributeStride:number,weights:number[],locks:Uint8Array,target:number,error:number,flags:string[]):[Uint32Array,number];
 }};
 await MeshoptSimplifier.ready;
 const index=MeshoptSimplifier.generatePositionRemap(surface,3);
 // Discard original duplicate vertex records before simplification; retaining
 // unused copies would classify the vertex as a seam even after reindexing.
 const compactIndex=new Int32Array(index.length).fill(-1),packed=new Float32Array(surface.length);
 let count=0;
 for(let i=0;i<index.length;i++){
  const v=index[i];
  if(compactIndex[v]<0){compactIndex[v]=count;packed.set(surface.subarray(v*3,v*3+3),count++*3);}
  index[i]=compactIndex[v];
 }
 const vertices=packed.subarray(0,count*3);
 const flags=['ErrorAbsolute','LockBorder',...(localTopologyLocks?['RegularizeLight']:[])];
 let [small,errorMm]=MeshoptSimplifier.simplify(index,vertices,3,targetTriangles*3,toleranceMm,flags);
 if(protectTopology){
  let locked=new Uint8Array(count);
  for(let iteration=0;iteration<(localTopologyLocks?28:6);iteration++){
   const bad=problemEdges(small,count);
   if(!bad.length)break;
   let protection=localTopologyLocks?new Uint8Array(count):locked;
   for(const j of bad)protection[j]=1;
   // Constrain native edges around a pinch instead of removing triangles.
   // For the dense mesh, expand only the neighbourhood just found. Growing
   // earlier locks at each retry eventually freezes almost the entire mesh.
   for(let ring=0;ring<(localTopologyLocks?6:2);ring++){
    const next=protection.slice();
    for(let i=0;i<index.length;i+=3)
     if(protection[index[i]]||protection[index[i+1]]||protection[index[i+2]])next[index[i]]=next[index[i+1]]=next[index[i+2]]=1;
    protection=next;
   }
   if(localTopologyLocks)for(let j=0;j<count;j++)locked[j]|=protection[j];
   else locked=protection;
   [small,errorMm]=MeshoptSimplifier.simplifyWithAttributes(index,vertices,3,new Float32Array(0),0,[],locked,targetTriangles*3,toleranceMm,flags);
  }
  assert.equal(problemEdges(small,count).length,0,'Topology-preserving simplification did not converge');
 }
 assert.ok(small.length<=1230000&&errorMm<=toleranceMm,'Browser budget and error: '+small.length/3+' triangles, '+errorMm+' mm');
 if(!fair){
  const positions=new Float32Array(small.length*3);
  for(let i=0;i<small.length;i++)positions.set(vertices.subarray(small[i]*3,small[i]*3+3),i*3);
  return {positions,errorMm,maxFairingMm:0};
 }
 const {surface:positions,maxFairingMm}=fairMesh(vertices,small);
 return {positions,errorMm,maxFairingMm};
}

function fairMesh(original:Float32Array,indices:Uint32Array){
 // Neighbour smoothing acts on the actual shared geometry, never just the
 // display. Bound cumulative movement relative to each source mesh vertex.
 let vertices=original.slice(),scratch=new Float32Array(vertices.length);
 const counts=new Uint16Array(vertices.length/3),sums=new Float32Array(vertices.length);
 for(const factor of [.54,-.45,.54,-.45,.54,-.45]){
  counts.fill(0);sums.fill(0);
  for(let i=0;i<indices.length;i+=3)for(let k=0;k<3;k++){
   const a=indices[i+k],b=indices[i+(k+1)%3];
   counts[a]++;counts[b]++;
   for(let o=0;o<3;o++){
    sums[a*3+o]+=vertices[b*3+o];sums[b*3+o]+=vertices[a*3+o];
   }
  }
  scratch.set(vertices);
  for(let j=0;j<counts.length;j++){
   if(!counts[j]||Math.abs(original[j*3+1])>288)continue;
   const i=j*3,c=counts[j];
   const dx=vertices[i]+factor*(sums[i]/c-vertices[i])-original[i];
   const dy=vertices[i+1]+factor*(sums[i+1]/c-vertices[i+1])-original[i+1];
   const dz=vertices[i+2]+factor*(sums[i+2]/c-vertices[i+2])-original[i+2];
   const bounded=Math.min(1,1.7/Math.max(1e-9,Math.hypot(dx,dy,dz)));
   scratch[i]=original[i]+dx*bounded;scratch[i+1]=original[i+1]+dy*bounded;scratch[i+2]=original[i+2]+dz*bounded;
  }
  [vertices,scratch]=[scratch,vertices];
 }
 let maxFairingMm=0;
 const surface=new Float32Array(indices.length*3);
 for(let i=0;i<indices.length;i++){
  const j=indices[i]*3;
  maxFairingMm=Math.max(maxFairingMm,Math.hypot(vertices[j]-original[j],vertices[j+1]-original[j+1],vertices[j+2]-original[j+2]));
  surface.set(vertices.subarray(j,j+3),i*3);
 }
 return {surface,maxFairingMm};
}

function problemEdges(indices:Uint32Array,n:number){
 const counts=new Map<number,number>();
 for(let i=0;i<indices.length;i+=3)for(let j=0;j<3;j++){
  const a=indices[i+j],b=indices[i+(j+1)%3],k=Math.min(a,b)*n+Math.max(a,b);
  counts.set(k,(counts.get(k)??0)+1);
 }
 const vertices:number[]=[];
 for(const [k,count] of counts)if(count!==2)vertices.push(Math.floor(k/n),k%n);
 return vertices;
}
