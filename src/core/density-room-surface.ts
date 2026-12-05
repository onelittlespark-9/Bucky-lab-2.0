type V=[number,number,number];

// Smooth the exterior extracted from the registered source, not the source
// HU samples. A shared grid corner moves once, so surface edges stay attached
// and both room views can use the same triangles. A Taubin pair counters
// shrinkage, and a hard source-space displacement limit bounds approximation.
export class DensityRoomSurface {
 private readonly vertices:Int32Array;
 private readonly edges:Uint8Array;
 private readonly cornerIds:number[]=[];
 private readonly originals:number[]=[];
 private readonly offsets:number[];
 constructor(private readonly grid:V,private readonly cellMm:V){
  const [x,y,z]=grid;
  // Padded grid of voxel corners, distinct from centre-sampled occupancy.
  this.vertices=new Int32Array(x*y*z).fill(-1);
  this.edges=new Uint8Array(x*y*z);
  this.offsets=[-1,1,-x,x,-x*y,x*y];
 }
 addFace(corners:readonly number[][],points:number[],x:number,y:number,z:number){
  const ids=corners.map(([dx,dy,dz],j)=>{
   const id=((z+dz)*this.grid[1]+y+dy)*this.grid[0]+x+dx;
   if(this.vertices[id]===-1){
    this.vertices[id]=this.originals.length/3;
    this.originals.push(points[j*3],points[j*3+1],points[j*3+2]);
   }
   return id;
  });
  for(let j=0;j<4;j++){
   const a=ids[j],b=ids[(j+1)%4],direction=this.offsets.indexOf(b-a);
   this.edges[a]|=1<<direction;
   this.edges[b]|=1<<(direction^1);
  }
  this.cornerIds.push(ids[0],ids[1],ids[2],ids[0],ids[2],ids[3]);
 }
 smooth(){
  const originals=Float32Array.from(this.originals),vertexGrids=new Int32Array(originals.length/3);
  for(let i=0;i<this.vertices.length;i++)if(this.vertices[i]>=0)vertexGrids[this.vertices[i]]=i;
  let a=originals.slice(),b=a.slice();
  for(const step of [.65,-.67,.65,-.67,.65,-.67,.65,-.67,.65,-.67,.65,-.67,.65,-.67,.65,-.67]){
   for(let i=0;i<vertexGrids.length;i++){
    const id=vertexGrids[i],edges=this.edges[id],at=i*3;
    let n=0,sx=0,sy=0,sz=0;
    for(let k=0;k<6;k++)if(edges&(1<<k)){
     const j=this.vertices[id+this.offsets[k]]*3;
     sx+=a[j];sy+=a[j+1];sz+=a[j+2];n++;
    }
    b[at]=a[at]+step*(sx/n-a[at]);
    b[at+1]=a[at+1]+step*(sy/n-a[at+1]);
    b[at+2]=a[at+2]+step*(sz/n-a[at+2]);
   }
   [a,b]=[b,a];
  }
  const limit=Math.min(...this.cellMm)*.85;
  for(let i=0;i<a.length;i+=3){
   const dx=a[i]-originals[i],dy=a[i+1]-originals[i+1],dz=a[i+2]-originals[i+2],d=Math.hypot(dx,dy,dz);
   if(d>limit){const t=limit/d;a[i]=originals[i]+dx*t;a[i+1]=originals[i+1]+dy*t;a[i+2]=originals[i+2]+dz*t;}
  }
  const out=new Float32Array(this.cornerIds.length*3);
  for(let i=0;i<this.cornerIds.length;i++){
   const j=this.vertices[this.cornerIds[i]]*3;
   out[i*3]=a[j];out[i*3+1]=a[j+1];out[i*3+2]=a[j+2];
  }
  return out;
 }
}

// Distinguish air enclosed within the skin contour from exterior space.
// Work slice by slice so a regional crop through the lungs or bowel does not
// turn an internal air space into an apparent hole in the patient's skin.
export function externalSkinMask(skin:Uint8Array,[nx,ny,nz]:V){
 const n=nx*ny,outer=skin.slice(),visited=new Uint8Array(n),queue=new Int32Array(n);
 for(let z=0;z<nz;z++){
  const offset=z*n;
  visited.fill(0);
  let head=0,tail=0;
  function push(i:number){
   if(!visited[i]&&!skin[offset+i]){visited[i]=1;queue[tail++]=i;}
  }
  for(let x=0;x<nx;x++){push(x);push((ny-1)*nx+x);}
  for(let y=0;y<ny;y++){push(y*nx);push(y*nx+nx-1);}
  while(head<tail){
   const i=queue[head++],x=i%nx,y=Math.floor(i/nx);
   if(x>0)push(i-1);if(x<nx-1)push(i+1);
   if(y>0)push(i-nx);if(y<ny-1)push(i+nx);
  }
  for(let i=0;i<n;i++)if(!visited[i])outer[offset+i]=1;
 }
 return outer;
}
