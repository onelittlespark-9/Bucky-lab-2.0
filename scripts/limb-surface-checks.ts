export function examiner(shell:Float32Array){
 const bin=(v:number)=>Math.floor(v/7),table=new Map<string,number[]>();
 for(let i=0;i<shell.length;i+=9){
  const q=[shell[i+1],shell[i+4],shell[i+7]],r=[shell[i+2],shell[i+5],shell[i+8]];
  for(let y=bin(Math.min(...q));y<=bin(Math.max(...q));y++)for(let z=bin(Math.min(...r));z<=bin(Math.max(...r));z++){
   const key=y+','+z;let bucket=table.get(key);if(!bucket){bucket=[];table.set(key,bucket);}bucket.push(i);
  }
 }
 return (x:number,y:number,z:number)=>{
  let hits=0;
  for(const i of table.get(bin(y)+','+bin(z))??[]){
   const ax=shell[i],ay=shell[i+1],az=shell[i+2],uy=shell[i+4]-ay,uz=shell[i+5]-az,vy=shell[i+7]-ay,vz=shell[i+8]-az;
   const d=uy*vz-uz*vy;if(Math.abs(d)<1e-9)continue;
   const u=((y-ay)*vz-(z-az)*vy)/d,v=(uy*(z-az)-uz*(y-ay))/d;
   if(u>=0&&v>=0&&u+v<=1&&ax+(shell[i+3]-ax)*u+(shell[i+6]-ax)*v>x)hits++;
  }
  return hits%2===1;
 };
}

function outline(shell:Float32Array){
 const left=new Float32Array(121).fill(Infinity),right=new Float32Array(121).fill(-Infinity);
 for(let i=0;i<shell.length;i+=9)for(const [a,b] of [[i,i+3],[i+3,i+6],[i+6,i]]){
  const u=shell[a+1]+60,v=shell[b+1]+60;if(u===v)continue;
  for(let y=Math.max(0,Math.ceil(Math.min(u,v)));y<=Math.min(120,Math.floor(Math.max(u,v)));y++){
   const x=shell[a]+(y-u)/(v-u)*(shell[b]-shell[a]);left[y]=Math.min(left[y],x);right[y]=Math.max(right[y],x);
  }
 }
 return [left,right] as const;
}
export function outlineArea(shell:Float32Array){
 const [left,right]=outline(shell);
 return right.reduce((sum,x,i)=>sum+x-left[i],0);
}
export function ripple(shell:Float32Array){
 const [left,right]=outline(shell);
 const r=[left,right].flatMap(l=>Array.from(l.subarray(1,-1),(x,i)=>Math.abs(l[i]+l[i+2]-2*x))).sort((a,b)=>a-b);
 return r[Math.floor(r.length*.95)];
}
// Clip potentially low triangles against the detector's physical X/Y
// footprint before measuring their lowest point. Looking only at vertices
// already within that footprint misses intersecting boundary triangles.
export function minReceptorZ(shell:Float32Array,w:number,h:number){
 type Point=[number,number,number];
 let best=Infinity;
 const bounds=[[0,1,w/2],[0,-1,w/2],[1,1,h/2],[1,-1,h/2]] as const;
 for(let i=0;i<shell.length;i+=9){
  if(Math.min(shell[i+2],shell[i+5],shell[i+8])>=best)continue;
  let polygon:Point[]=[[shell[i],shell[i+1],shell[i+2]],[shell[i+3],shell[i+4],shell[i+5]],[shell[i+6],shell[i+7],shell[i+8]]];
  for(const [a,sign,limit] of bounds){
   const kept:Point[]=[];
   for(let j=0;j<polygon.length;j++){
    const from=polygon[j],to=polygon[(j+1)%polygon.length];
    const d0=limit-sign*from[a],d1=limit-sign*to[a];
    if(d0>=0)kept.push(from);
    if((d0>=0)!==(d1>=0)){
     const t=d0/(d0-d1);
     kept.push([from[0]+t*(to[0]-from[0]),from[1]+t*(to[1]-from[1]),from[2]+t*(to[2]-from[2])]);
    }
   }
   polygon=kept;if(!polygon.length)break;
  }
  for(const p of polygon)best=Math.min(best,p[2]);
 }
 return best;
}
