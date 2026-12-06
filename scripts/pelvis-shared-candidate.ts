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

export async function simplifyReviewSurface(surface:Float32Array){
 const tool='three/addons/libs/meshopt_simplifier.module.js';
 const {MeshoptSimplifier}=await import(tool) as {MeshoptSimplifier:{
  ready:Promise<void>;generatePositionRemap(p:Float32Array,stride:number):Uint32Array;
  simplify(indices:Uint32Array,vertices:Float32Array,stride:number,target:number,error:number,flags:string[]):[Uint32Array,number];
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
 const [small,errorMm]=MeshoptSimplifier.simplify(index,vertices,3,720000,.35,['ErrorAbsolute','LockBorder']);
 assert.ok(small.length<=1230000&&errorMm<=.35,'Browser budget and error: '+small.length/3+' triangles, '+errorMm+' mm');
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
