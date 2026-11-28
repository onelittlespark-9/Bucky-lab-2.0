import * as THREE from 'three';
import type {RegionalMesh} from './regional-mesh';
// Deterministic educational intrapulmonary vessel supplement. Not segmented vessels.
// Fit to the actual lung mesh's sampled detector-independent 3D depth envelope.
// Closed tapered tubes are added to the same regional mesh before any patient pose.
export function addChestVessels(mesh:RegionalMesh):RegionalMesh{
 const reg=mesh.registration;
 if(!reg||reg.region!=='Chest'||!reg.materials||reg.muscles.includes('synthetic_pulmonary_vessels'))return mesh;
 const names=[...reg.bones,...reg.muscles],extra:number[]=[];
 const cell=8;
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
   const x=Math.round((medial?1-fx:fx)*(w-1)),y=Math.round(fy*(h-1)),k=y*w+x;
   if(high[k]-low[k]<16)return null;
   return new THREE.Vector3(xmin+x*cell,ymin+y*cell,low[k]+fz*(high[k]-low[k]));
  }
  function inside(p:THREE.Vector3,r:number){
   const x=Math.round((p.x-xmin)/cell),y=Math.round((p.y-ymin)/cell),k=y*w+x;
   return x>=0&&x<w&&y>=0&&y<h&&p.z>=low[k]+r&&p.z<=high[k]-r;
  }
  function tube(a:THREE.Vector3,b:THREE.Vector3,r:number){
   const d=b.clone().sub(a),length=d.length();if(length<4)return false;
   for(let j=0;j<=Math.ceil(length/4);j++){const t=j/Math.ceil(length/4);if(!inside(a.clone().lerp(b,t),r))return false;}
   const g=new THREE.CylinderGeometry(r*.65,r,length,8,1,false);
   g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize()));
   const centre=a.clone().add(b).multiplyScalar(.5);g.translate(centre.x,centre.y,centre.z);
   const p=g.getAttribute('position'),ix=g.getIndex()!;
   for(let j=0;j<ix.count;j++){const k=ix.getX(j);extra.push(p.getX(k),p.getY(k),p.getZ(k));}
   g.dispose();return true;
  }
  const root=sample(.32,.48,.5)??sample(.45,.48,.5);if(!root)continue;
  for(const [fy,fz] of [[.22,.35],[.35,.65],[.55,.3],[.70,.65],[.82,.48]]){
   const mid=sample(.52,fy,fz);if(!mid||!tube(root,mid,2.8))continue;
   for(const dy of [-.09,.07]){
    const end=sample(.73,fy+dy,fz);if(!end||!tube(mid,end,1.8))continue;
    for(const dz of [-.15,.15]){
     const tip=sample(.85,fy+dy*.65,Math.max(.2,Math.min(.8,fz+dz)));
     if(tip)tube(end,tip,.9);
    }
   }
  }
 }
 if(!extra.length)return mesh;
 const positions=new Float32Array(mesh.positions.length+extra.length);positions.set(mesh.positions);positions.set(extra,mesh.positions.length);
 const layers=new Uint16Array(mesh.layers.length+extra.length/9);layers.set(mesh.layers);layers.fill(mesh.structures,mesh.layers.length);
 return {...mesh,positions,layers,structures:mesh.structures+1,registration:{...reg,muscles:[...reg.muscles,'synthetic_pulmonary_vessels'],materials:[...reg.materials,'soft']}};
}
