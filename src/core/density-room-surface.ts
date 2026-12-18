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

// Keep partial-volume information across the 2×2×2 source blocks instead
// of snapping the visible boundary to the faces of a majority-vote voxel.
export function densityIsoExterior(fractions:Float32Array,skin:Uint8Array,outer:Uint8Array,[nx,ny,nz]:V,point:(x:number,y:number,z:number)=>V){
 const X=nx+2,Y=ny+2,Z=nz+2,plane=X*Y;
 let field=new Float32Array(plane*Z);
 for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
  const i=(z*ny+y)*nx+x;
  field[(z+1)*plane+(y+1)*X+x+1]=outer[i]&&!skin[i]?1:fractions[i];
 }
 // A separable one-cell filter keeps subcell interpolation continuous
 // without rounding the contact proxy or touching a density sample.
 for(const d of [1,X,plane]){
  const filtered=new Float32Array(field.length);
  for(let z=1;z<Z-1;z++)for(let y=1;y<Y-1;y++)for(let x=1;x<X-1;x++){
   const i=z*plane+y*X+x;
   // Replicate acquired edge samples along this axis. Padding itself stays
   // outside so the rectangular limits of the regional crop are explicit.
   const at=d===1?x:d===X?y:z,last=d===1?nx:d===X?ny:nz;
   filtered[i]=((at===1?field[i]:field[i-d])+2*field[i]+(at===last?field[i]:field[i+d]))*.25;
  }
  field=filtered;
 }
 const offsets=[0,1,X,X+1,plane,plane+1,plane+X,plane+X+1];
 const tetra=[[0,1,3,7],[0,3,2,7],[0,2,6,7],[0,6,4,7],[0,4,5,7],[0,5,1,7]],out:number[]=[];
 const iso=.50001; // avoid zero-area faces when a sample is exactly 0.5
 const axis=(id:number,j:number)=>(id>>j)&1;
 for(let z=0;z<Z-1;z++)for(let y=0;y<Y-1;y++)for(let x=0;x<X-1;x++){
  const i=z*plane+y*X+x,first=field[i]>=iso;
  if(offsets.every(d=>(field[i+d]>=iso)===first))continue;
  const value=offsets.map(d=>field[i+d]);
  function edge(a:number,b:number):V{
   // Evaluate shared edges in canonical order, including across cubes.
   if(a>b)[a,b]=[b,a];
   const t=(iso-value[a])/(value[b]-value[a]);
   const coordinate=(g:number,j:number)=>g-1+axis(a,j)+t*(axis(b,j)-axis(a,j));
   return point(coordinate(x,0),coordinate(y,1),coordinate(z,2));
  }
  for(const tet of tetra){
   const inside=tet.filter(k=>value[k]>=iso),outside=tet.filter(k=>value[k]<iso);
   if(!inside.length||!outside.length)continue;
   // Under the source-to-room basis, increasing source X becomes room −X,
   // source Y becomes +Z and source Z becomes +Y.
   const direction=[0,1,2].map(j=>outside.reduce((s,k)=>s+axis(k,j)/outside.length,0)-inside.reduce((s,k)=>s+axis(k,j)/inside.length,0));
   const emit=(a:V,b:V,c:V)=>{
    const u=b.map((q,j)=>q-a[j]),v=c.map((q,j)=>q-a[j]);
    const dot=-(u[1]*v[2]-u[2]*v[1])*direction[0]+(u[2]*v[0]-u[0]*v[2])*direction[2]+(u[0]*v[1]-u[1]*v[0])*direction[1];
    out.push(...a,...(dot<0?c:b),...(dot<0?b:c));
   };
   if(inside.length===1)emit(edge(inside[0],outside[0]),edge(inside[0],outside[1]),edge(inside[0],outside[2]));
   else if(outside.length===1)emit(edge(inside[0],outside[0]),edge(inside[1],outside[0]),edge(inside[2],outside[0]));
   else{
    const a=edge(inside[0],outside[0]),b=edge(inside[0],outside[1]),c=edge(inside[1],outside[1]),d=edge(inside[1],outside[0]);
    emit(a,b,c);emit(a,c,d);
   }
  }
 }
 return Float32Array.from(out);
}
