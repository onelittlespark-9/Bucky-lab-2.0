import * as THREE from 'three';
import type {RegionalMesh} from './regional-mesh';
// Deterministic educational intrapulmonary vessel supplement. Not segmented vessels.
// Fit to the actual lung mesh's sampled detector-independent 3D depth envelope.
// Closed tapered tubes are added to the same regional mesh before any patient pose.
export function addChestVessels(mesh:RegionalMesh):RegionalMesh{
 const reg=mesh.registration;
 if(!reg||reg.region!=='Chest'||!reg.materials||reg.muscles.includes('synthetic_pulmonary_vessels'))return mesh;
 const names=[...reg.bones,...reg.muscles],extra:number[]=[];
 const cell=4;
 for(const name of ['lung_l','lung_r']){
  const layer=names.indexOf(name);if(layer<0)continue;
  let xmin=Infinity,xmax=-Infinity,ymin=Infinity,ymax=-Infinity;
  for(let i=0;i<mesh.layers.length;i++)if(mesh.layers[i]===layer)for(let j=0;j<9;j+=3){
   const x=mesh.positions[i*9+j],y=mesh.positions[i*9+j+1];
   xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);ymin=Math.min(ymin,y);ymax=Math.max(ymax,y);
  }
  if(!(xmax>xmin+30&&ymax>ymin+60))continue;
  const w=Math.ceil((xmax-xmin)/cell)+1,h=Math.ceil((ymax-ymin)/cell)+1;
  const low=new Float32Array(w*h).fill(Infinity),high=new Float32Array(w*h).fill(-Infinity);
  for(let i=0;i<mesh.layers.length;i++)if(mesh.layers[i]===layer){
   const o=i*9,p=mesh.positions,a=[p[o],p[o+1],p[o+2]],b=[p[o+3],p[o+4],p[o+5]],c=[p[o+6],p[o+7],p[o+8]];
   const d=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);if(Math.abs(d)<1e-7)continue;
   const x0=Math.max(0,Math.floor((Math.min(a[0],b[0],c[0])-xmin)/cell)),x1=Math.min(w-1,Math.ceil((Math.max(a[0],b[0],c[0])-xmin)/cell));
   const y0=Math.max(0,Math.floor((Math.min(a[1],b[1],c[1])-ymin)/cell)),y1=Math.min(h-1,Math.ceil((Math.max(a[1],b[1],c[1])-ymin)/cell));
   for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const X=xmin+x*cell,Y=ymin+y*cell,u=((X-a[0])*(c[1]-a[1])-(Y-a[1])*(c[0]-a[0]))/d,v=((b[0]-a[0])*(Y-a[1])-(b[1]-a[1])*(X-a[0]))/d;
    if(u<0||v<0||u+v>1)continue;
    const z=a[2]+u*(b[2]-a[2])+v*(c[2]-a[2]),k=y*w+x;
    low[k]=Math.min(low[k],z);high[k]=Math.max(high[k],z);
   }
  }
  const medial=Math.abs(xmin)<Math.abs(xmax)?0:1;
  function sample(fx:number,fy:number,fz:number){
   const x=Math.round((medial?1-fx:fx)*(w-1)),y=Math.round(fy*(h-1));
   // Search a small neighbourhood when a segment boundary leaves a gap
   // in the sampled envelope. Never extend beyond the lung depth bounds.
   for(let r=0;r<=2;r++)for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){
    if(Math.max(Math.abs(dx),Math.abs(dy))!==r)continue;
    const xx=x+dx,yy=y+dy,k=yy*w+xx;
    if(xx<0||xx>=w||yy<0||yy>=h||!(high[k]-low[k]>=16))continue;
    return new THREE.Vector3(xmin+xx*cell,ymin+yy*cell,low[k]+fz*(high[k]-low[k]));
   }
   return null;
  }
  function inside(p:THREE.Vector3,r:number){
   const x=Math.round((p.x-xmin)/cell),y=Math.round((p.y-ymin)/cell),k=y*w+x;
   return x>=0&&x<w&&y>=0&&y<h&&p.z>=low[k]+r&&p.z<=high[k]-r;
  }
  function tube(a:THREE.Vector3,b:THREE.Vector3,r:number,endRadius=r*.65){
   const d=b.clone().sub(a),length=d.length();if(length<2)return false;
   for(let j=0;j<=Math.ceil(length/2);j++){const t=j/Math.ceil(length/2);if(!inside(a.clone().lerp(b,t),r+(endRadius-r)*t))return false;}
   const g=new THREE.CylinderGeometry(endRadius,r,length,12,1,false);
   g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize()));
   const centre=a.clone().add(b).multiplyScalar(.5);g.translate(centre.x,centre.y,centre.z);
   const p=g.getAttribute('position'),ix=g.getIndex()!;
   for(let j=0;j<ix.count;j++){const k=ix.getX(j);extra.push(p.getX(k),p.getY(k),p.getZ(k));}
   g.dispose();return true;
  }
  // Two depth-separated branching networks. Proximal vessels have a
  // greater calibre than peripheral vessels; all are explicitly synthetic.
  // A curved path sampled within the source envelope avoids the many
  // rejected straight root-to-periphery chords of the original supplement.
  type Sample=[number,number,number];
  function route(start:Sample,end:Sample,r0:number,r1:number,steps:number){
   let prev=sample(...start);if(!prev)return false;
   const initial=extra.length;
   for(let i=1;i<=steps;i++){
    const t=i/steps,pt:Sample=[start[0]+(end[0]-start[0])*t,start[1]+(end[1]-start[1])*t,start[2]+(end[2]-start[2])*t];
    const next=sample(...pt);
    if(!next){extra.length=initial;return false;}
    if(prev.distanceTo(next)<2)continue;
    if(!tube(prev,next,r0+(r1-r0)*(i-1)/steps,r0+(r1-r0)*t)){extra.length=initial;return false;}
    prev=next;
   }
   return extra.length>initial;
  }
  for(const depth of [.37,.63]){
   const root:Sample=[.30,.48,depth];
   for(const fy of [.19,.31,.44,.57,.70,.82]){
    const mid:Sample=[.52,fy,depth];
    if(!route(root,mid,4.0,2.4,5))continue;
    for(const dy of [-.075,.065]){
     const end:Sample=[.73,Math.max(.12,Math.min(.88,fy+dy)),depth];
     if(!route(mid,end,2.4,1.25,3))continue;
     for(const dz of [-.10,.10]){
      const tip:Sample=[.86,Math.max(.12,Math.min(.88,fy+dy*1.35)),depth+dz];
      route(end,tip,1.25,.65,3);
     }
    }
   }
  }
 }
 if(!extra.length)return mesh;
 const positions=new Float32Array(mesh.positions.length+extra.length);positions.set(mesh.positions);positions.set(extra,mesh.positions.length);
 const layers=new Uint16Array(mesh.layers.length+extra.length/9);layers.set(mesh.layers);layers.fill(mesh.structures,mesh.layers.length);
 return {...mesh,positions,layers,structures:mesh.structures+1,registration:{...reg,muscles:[...reg.muscles,'synthetic_pulmonary_vessels'],materials:[...reg.materials,'soft']}};
}
