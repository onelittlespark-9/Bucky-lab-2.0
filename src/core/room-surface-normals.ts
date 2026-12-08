// Smooth only the displayed outer envelope. The triangles, acquisition mesh
// and detector values are never edited. Equipment and exposed bone retain
// their own shading.
const cache=new WeakMap<Float32Array,Float32Array>();
export function roomSurfaceNormals(positions:Float32Array,{passes=2,minDot=.60}:{passes?:number;minDot?:number}={}):Float32Array{
 const defaultNormalField=passes===2&&minDot===.60;
 const cached=defaultNormalField?cache.get(positions):undefined;if(cached)return cached;
 // These are offsets into XYZ triples, not vertex ordinals.
 const vertices=new Map<string,number>(),cornerOffsets=new Uint32Array(positions.length/3),sums:number[]=[];
 for(let i=0;i<positions.length;i+=3){
  // The triangle inputs repeat vertices. Weld to one micron to absorb
  // arithmetic noise in the posed coordinates, not nearby skin surfaces.
  const key=`${Math.round(positions[i]*1000)},${Math.round(positions[i+1]*1000)},${Math.round(positions[i+2]*1000)}`;
  let index=vertices.get(key);
  if(index===undefined){index=sums.length;vertices.set(key,index);sums.push(0,0,0);}
  cornerOffsets[i/3]=index;
 }
 for(let i=0;i<positions.length;i+=9){
  const ax=positions[i+3]-positions[i],ay=positions[i+4]-positions[i+1],az=positions[i+5]-positions[i+2];
  const bx=positions[i+6]-positions[i],by=positions[i+7]-positions[i+1],bz=positions[i+8]-positions[i+2];
  // Cross products weight each face by area; degenerate faces add nothing.
  const x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx;
  for(let j=0;j<3;j++){
   const k=cornerOffsets[i/3+j];sums[k]+=x;sums[k+1]+=y;sums[k+2]+=z;
  }
 }
 for(let i=0;i<sums.length;i+=3){
  const length=Math.hypot(sums[i],sums[i+1],sums[i+2]);
  if(length){sums[i]/=length;sums[i+1]/=length;sums[i+2]/=length;}
 }
 // Blend connected normals only, with a rejection threshold that keeps
 // opposite surfaces and steep crop boundaries from influencing each other.
 const previous=new Float32Array(sums.length),neighbours=new Float32Array(sums.length);
 for(let pass=0;pass<passes;pass++){
  previous.set(sums);neighbours.set(previous);
  for(let i=0;i<cornerOffsets.length;i+=3)for(let e=0;e<3;e++){
   const x=cornerOffsets[i+e],y=cornerOffsets[i+(e+1)%3];
   const alignment=previous[x]*previous[y]+previous[x+1]*previous[y+1]+previous[x+2]*previous[y+2];
   if(alignment<minDot)continue;
   for(let j=0;j<3;j++){neighbours[x+j]+=previous[y+j];neighbours[y+j]+=previous[x+j];}
  }
  for(let i=0;i<neighbours.length;i+=3){
   const size=Math.hypot(neighbours[i],neighbours[i+1],neighbours[i+2]);
   if(size){sums[i]=neighbours[i]/size;sums[i+1]=neighbours[i+1]/size;sums[i+2]=neighbours[i+2]/size;}
  }
 }
 const normals=new Float32Array(positions.length);
 for(let i=0;i<cornerOffsets.length;i++){
  const k=cornerOffsets[i],j=i*3;normals[j]=sums[k];normals[j+1]=sums[k+1];normals[j+2]=sums[k+2];
 }
 if(defaultNormalField)cache.set(positions,normals);
 return normals;
}
