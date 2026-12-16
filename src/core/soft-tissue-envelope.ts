import {fillProximalFootCalf,manifoldRegionalEnvelope,manifoldJointEnvelope} from './manifold-envelope';

// Educational outer envelope reconstructed from registered bone and muscle meshes.
// It is NOT scanned skin/fat. Per-structure scanline filling preserves separated
// bones/fingers better than a single bounding box. One-cell dilation models a
// small unsegmented soft-tissue margin. Output is a closed triangle mesh in mm.
export function buildSoftTissueEnvelope(positions:Float32Array,layers:Uint16Array,paddingMm=5,joint?:[number,number,number],options?:{hipMidlineX?:number;upperArmBoneLayers?:number;interpolatedLimbBoneLayers?:number;footAnkleZ?:number;gridAnchorMin?:number[];fineHandFrame?:boolean;splitSeedLayers?:ReadonlySet<number>;facialBoneLayers?:number}){
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 for(let i=0;i<positions.length;i++) {const j=i%3;min[j]=Math.min(min[j],positions[i]);max[j]=Math.max(max[j],positions[i]);}
 if(!positions.length||!min.every(Number.isFinite)||!max.every(Number.isFinite))throw Error('Missing envelope source geometry');
 const hip=options?.hipMidlineX,boneLayers=options?.upperArmBoneLayers??options?.interpolatedLimbBoneLayers??options?.facialBoneLayers;
 // A finer hand-frame grid with one lattice step of padding limits artificial
 // closure of digit gaps. The longest-axis bound controls mobile memory.
 const minStep=options?.facialBoneLayers?2.5:options?.fineHandFrame?1.5:3;
 const maxCells=options?.fineHandFrame?240:hip!==undefined?144:options?.footAnkleZ!==undefined?176:options?.upperArmBoneLayers?128:112;
 const step=Math.max(minStep,Math.max(...max.map((v,i)=>v-min[i]))/maxCells);
 const margin=Math.max(1,Math.min(3,Math.round(paddingMm/step)));
 // Expand the Foot grid by whole cells, rather than shifting the
 // sampling lattice under the existing heel, joints and toe gaps.
 const anchor=options?.gridAnchorMin;
 const origin=min.map((v,i)=>{
  const a=anchor?.[i];
  return (a!==undefined&&Number.isFinite(a)?a-Math.max(0,Math.ceil((a-v)/step))*step:v)-(margin+3)*step;
 }),dims=max.map((v,i)=>Math.ceil((v-origin[i])/step)+margin+4);
 const [nx,ny,nz]=dims,plane=nx*ny,at=(x:number,y:number,z:number)=>(z*ny+y)*nx+x;
 const occupied=new Uint8Array(nx*ny*nz),boneSupport=boneLayers?new Uint8Array(occupied.length):undefined,groups=new Map<number,number[]>();
 for(let i=0;i<layers.length;i++){const list=groups.get(layers[i]);if(list)list.push(i);else groups.set(layers[i],[i]);}
 const lo=new Float32Array(ny*nz),hi=new Float32Array(ny*nz);
 for(const [layer,group] of groups){
  const isBone=!!boneSupport&&layer<boneLayers!;
  function mark(i:number){occupied[i]=1;if(isBone)boneSupport![i]=1;}
  lo.fill(Infinity);hi.fill(-Infinity);
  const split=options?.splitSeedLayers?.has(layer)?new Map<number,number[]>():undefined;
  for(const i of group){
   const o=i*9,p=positions,ax=(p[o]-origin[0])/step,ay=(p[o+1]-origin[1])/step,az=(p[o+2]-origin[2])/step;
   const bx=(p[o+3]-origin[0])/step,by=(p[o+4]-origin[1])/step,bz=(p[o+5]-origin[2])/step,cx=(p[o+6]-origin[0])/step,cy=(p[o+7]-origin[1])/step,cz=(p[o+8]-origin[2])/step;
   const d=(by-ay)*(cz-az)-(bz-az)*(cy-ay);
   if(Math.abs(d)>1e-8)for(let z=Math.max(0,Math.ceil(Math.min(az,bz,cz)));z<=Math.min(nz-1,Math.floor(Math.max(az,bz,cz)));z++)for(let y=Math.max(0,Math.ceil(Math.min(ay,by,cy)));y<=Math.min(ny-1,Math.floor(Math.max(ay,by,cy)));y++){
    const u=((y-ay)*(cz-az)-(z-az)*(cy-ay))/d,v=((by-ay)*(z-az)-(bz-az)*(y-ay))/d;
    if(u<-.000001||v<-.000001||u+v>1.000001)continue;
    const x=ax+u*(bx-ax)+v*(cx-ax),k=z*ny+y;
    if(split){const hits=split.get(k);if(hits)hits.push(x);else split.set(k,[x]);}
    else{lo[k]=Math.min(lo[k],x);hi[k]=Math.max(hi[k],x);}
   }
   // Retain thin structures even if their triangles miss a scanline.
   for(const [x,y,z] of [[ax,ay,az],[bx,by,bz],[cx,cy,cz]])mark(at(Math.round(x),Math.round(y),Math.round(z)));
  }
  if(split)for(const [k,hits] of split){
   hits.sort((a,b)=>a-b);
   const unique=hits.filter((x,i)=>i===0||x-hits[i-1]>1e-5);
   const row=k*nx;
   // A shared edge can hit twice. An unpaired/open row retains its
   // sampled surface but must not invent a solid across separated digits.
   if(unique.length%2)for(const x of unique)mark(row+Math.round(x));
   else for(let i=0;i<unique.length;i+=2)
    for(let x=Math.max(0,Math.floor(unique[i]));x<=Math.min(nx-1,Math.ceil(unique[i+1]));x++)mark(row+x);
  }
  else for(let z=0;z<nz;z++)for(let y=0;y<ny;y++){const k=z*ny+y;if(!Number.isFinite(lo[k]))continue;for(let x=Math.max(0,Math.floor(lo[k]));x<=Math.min(nx-1,Math.ceil(hi[k]));x++)mark(at(x,y,z));}
 }
 let mask=occupied;
 for(let pass=0;pass<margin;pass++){
  const next=mask.slice();
  for(let z=1;z<nz-1;z++)for(let y=1;y<ny-1;y++)for(let x=1;x<nx-1;x++){const i=at(x,y,z);if(mask[i])for(const delta of [-1,1,-nx,nx,-plane,plane])next[i+delta]=1;}
  mask=next;
 }
 // Close internal voids, but leave exterior-connected finger gaps open.
 const outside=new Uint8Array(mask.length),queue=new Int32Array(mask.length);let head=0,tail=1;outside[0]=1;
 while(head<tail){const i=queue[head++],x=i%nx,y=Math.floor(i/nx)%ny,z=Math.floor(i/plane);
  for(const [delta,ok] of [[-1,x>0],[1,x<nx-1],[-nx,y>0],[nx,y<ny-1],[-plane,z>0],[plane,z<nz-1]] as const){const j=i+delta;if(ok&&!mask[j]&&!outside[j]){outside[j]=1;queue[tail++]=j;}}
 }
 const solid=Uint8Array.from(outside,v=>1-v);
 if(hip!==undefined||boneSupport){
  const supported=options?.footAnkleZ===undefined?solid:fillProximalFootCalf(solid,[nx,ny,nz],origin,step,options.footAnkleZ);
  return manifoldRegionalEnvelope(supported,occupied,[nx,ny,nz],origin,step,{midlineX:hip,boneSupport});
 }
 if(joint)return manifoldJointEnvelope(solid,[nx,ny,nz],origin,step,joint);
 const corners:number[]=[];
 // Record the actual surface edges. Smoothing a shared corner once (rather
 // than rounding each face separately) preserves the closed acquisition mesh.
 const edges=new Uint8Array(solid.length),delta=[-1,1,-nx,nx,-plane,plane];
 const directions=new Map(delta.map((d,i)=>[d,i]));
 // Oriented boundary faces, with shared grid vertices and no open crop planes.
 const faces=[{d:[-1,0,0],q:[[0,0,0],[0,0,1],[0,1,1],[0,1,0]]},{d:[1,0,0],q:[[1,0,0],[1,1,0],[1,1,1],[1,0,1]]},{d:[0,-1,0],q:[[0,0,0],[1,0,0],[1,0,1],[0,0,1]]},{d:[0,1,0],q:[[0,1,0],[0,1,1],[1,1,1],[1,1,0]]},{d:[0,0,-1],q:[[0,0,0],[0,1,0],[1,1,0],[1,0,0]]},{d:[0,0,1],q:[[0,0,1],[1,0,1],[1,1,1],[0,1,1]]}];
 for(let z=1;z<nz-1;z++)for(let y=1;y<ny-1;y++)for(let x=1;x<nx-1;x++)if(solid[at(x,y,z)])for(const {d,q} of faces){
  if(solid[at(x+d[0],y+d[1],z+d[2])])continue;
  const v=q.map(([a,b,c])=>at(x+a,y+b,z+c));
  for(let j=0;j<4;j++){
   const a=v[j],b=v[(j+1)%4],e=directions.get(b-a)!;
   edges[a]|=1<<e;edges[b]|=1<<(e^1);
  }
  corners.push(v[0],v[1],v[2],v[0],v[2],v[3]);
 }
 if(!corners.length)throw Error('Empty derived soft-tissue envelope');
 const out=new Float32Array(corners.length*3);
 const countBits=new Uint8Array(64);
 for(let i=1;i<64;i++)countBits[i]=countBits[i>>1]+(i&1);
 for(let k=0;k<corners.length;k++){
  const i=corners[k],m=edges[i],weight=.58/countBits[m],o=k*3;
  const shift=(axis:number)=>weight*(((m>>(axis+1))&1)-((m>>axis)&1));
  // Flat places do not move. Convex/concave transitions move less than
  // a third of a cell, so separated fingers and other narrow gaps stay open.
  out[o]=origin[0]+(i%nx-.5+shift(0))*step;
  out[o+1]=origin[1]+(Math.floor(i/nx)%ny-.5+shift(2))*step;
  out[o+2]=origin[2]+(Math.floor(i/plane)-.5+shift(4))*step;
 }
 return out;
}
