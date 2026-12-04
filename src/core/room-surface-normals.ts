// Smooth only the displayed outer envelope. The triangles, acquisition mesh
// and detector values are never edited. Equipment and exposed bone retain
// their own shading.
export function roomSurfaceNormals(positions:Float32Array):Float32Array{
 const vertices=new Map<string,number>(),cornerIndices=new Uint32Array(positions.length/3),sums:number[]=[];
 for(let i=0;i<positions.length;i+=3){
  // The triangle inputs repeat vertices. Weld to one micron to absorb
  // arithmetic noise in the posed coordinates, not nearby skin surfaces.
  const key=`${Math.round(positions[i]*1000)},${Math.round(positions[i+1]*1000)},${Math.round(positions[i+2]*1000)}`;
  let index=vertices.get(key);
  if(index===undefined){index=sums.length;vertices.set(key,index);sums.push(0,0,0);}
  cornerIndices[i/3]=index;
 }
 for(let i=0;i<positions.length;i+=9){
  const ax=positions[i+3]-positions[i],ay=positions[i+4]-positions[i+1],az=positions[i+5]-positions[i+2];
  const bx=positions[i+6]-positions[i],by=positions[i+7]-positions[i+1],bz=positions[i+8]-positions[i+2];
  // Cross products weight each face by area; degenerate faces add nothing.
  const x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx;
  for(let j=0;j<3;j++){
   const k=cornerIndices[i/3+j];sums[k]+=x;sums[k+1]+=y;sums[k+2]+=z;
  }
 }
 for(let i=0;i<sums.length;i+=3){
  const length=Math.hypot(sums[i],sums[i+1],sums[i+2]);
  if(length){sums[i]/=length;sums[i+1]/=length;sums[i+2]/=length;}
 }
 const normals=new Float32Array(positions.length);
 for(let i=0;i<cornerIndices.length;i++){
  const k=cornerIndices[i],j=i*3;normals[j]=sums[k];normals[j+1]=sums[k+1];normals[j+2]=sums[k+2];
 }
 return normals;
}
