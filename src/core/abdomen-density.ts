import {detectorSampleBounds} from './detector-aperture';
import {smoothLateralCervicalDisplay} from './cervical-detector-display';
import {parseAbdomenLandmarks,type AbdomenLandmark} from './abdomen-field-guide';
import type {RegionalMesh} from './regional-mesh';
import {densityRegionSlug,type RegisteredDensityRegion} from './registered-density-regions';
import type {ElbowSettings} from './mesh-elbow';
import {chestSpectrum,relativeDetectorFluence} from './chest-physics';
import {detectorPrimaryTransmission,simulateDetector} from './detector-physics';
import {processRegionalImage} from './regional-image';
import {DensityRoomSurface,densityIsoExterior,externalSkinMask} from './density-room-surface';
import {DENSITY_ROOM_CONTEXT_DIR,DENSITY_ROOM_CONTEXT_FRAME,densitySourcePoint} from './density-source-frame';
type V=[number,number,number];
export type AbdomenDensity={region?:RegisteredDensityRegion;hu:Int16Array;dimensions:V;spacingMm:V;centre:V;abdomenLandmarks?:readonly AbdomenLandmark[]};
export type AbdomenPose={density:AbdomenDensity;cos:number;sin:number;x:number;y:number;z:number};
export const ABDOMEN_SOURCE='TotalSegmentator v2.0.1 s1397 / PyVista, CC BY 4.0';
export const DENSITY_AIR_CUTOFF_HU=-950;
const index=(x:number,y:number,z:number,nx:number,ny:number)=>(z*ny+y)*nx+x;
export function densityMesh(d:AbdomenDensity):RegionalMesh{
 const [nx,ny,nz]=d.dimensions,[sx,sy,sz]=d.spacingMm;
 // Approximate six-millimetre voxel envelope from the exact source grid.
 // Keep this legacy mesh for detector contact. The separately smoothed
 // optical exterior never alters contact, pose or the tracked HU samples.
 const step=2,X=Math.ceil(nx/step),Y=Math.ceil(ny/step),Z=Math.ceil(nz/step),n=X*Y*Z;
 const skin=new Uint8Array(n),bone=new Uint8Array(n),fractions=(d.region==='Abdomen'||d.region==='Lumbar spine')?new Float32Array(n):undefined;
 for(let z=0;z<Z;z++)for(let y=0;y<Y;y++)for(let x=0;x<X;x++){
  let body=0,dense=0,total=0;
  for(let dz=0;dz<step;dz++)for(let dy=0;dy<step;dy++)for(let dx=0;dx<step;dx++){
   const a=x*step+dx,b=y*step+dy,c=z*step+dz;if(a>=nx||b>=ny||c>=nz)continue;
   const hu=d.hu[index(a,b,c,nx,ny)];total++;if(hu>-350)body++;if(hu>250)dense++;
  }
  const i=index(x,y,z,X,Y);skin[i]=Number(body>=total/2);bone[i]=Number(dense>=total/3);if(fractions)fractions[i]=body/total;
 }
 const positions:number[]=[],layers:number[]=[],outer=externalSkinMask(skin,[X,Y,Z]);
 const roomSkin=d.region==='Abdomen'?null:new DensityRoomSurface([X+1,Y+1,Z+1],[sx*step,sy*step,sz*step]);
 const faces=[{dir:[-1,0,0],corners:[[0,0,0],[0,0,1],[0,1,1],[0,1,0]]},{dir:[1,0,0],corners:[[1,0,0],[1,1,0],[1,1,1],[1,0,1]]},{dir:[0,-1,0],corners:[[0,0,0],[1,0,0],[1,0,1],[0,0,1]]},{dir:[0,1,0],corners:[[0,1,0],[0,1,1],[1,1,1],[1,1,0]]},{dir:[0,0,-1],corners:[[0,0,0],[0,1,0],[1,1,0],[1,0,0]]},{dir:[0,0,1],corners:[[0,0,1],[1,0,1],[1,1,1],[0,1,1]]}];
 for(const [layer,mask] of (roomSkin?[bone,skin,outer]:[bone,skin]).entries())for(let z=0;z<Z;z++)for(let y=0;y<Y;y++)for(let x=0;x<X;x++){
  if(!mask[index(x,y,z,X,Y)])continue;
  for(const face of faces){const a=x+face.dir[0],b=y+face.dir[1],c=z+face.dir[2];if(a>=0&&a<X&&b>=0&&b<Y&&c>=0&&c<Z&&mask[index(a,b,c,X,Y)])continue;
   const points=face.corners.flatMap(q=>densitySourcePoint(Math.min(nx,(x+q[0])*step)-.5,Math.min(ny,(y+q[1])*step)-.5,Math.min(nz,(z+q[2])*step)-.5,d.spacingMm,d.centre));
   if(layer===2)roomSkin?.addFace(face.corners,points,x,y,z);
   else{for(const j of [0,1,2,0,2,3])positions.push(points[j*3],points[j*3+1],points[j*3+2]);layers.push(layer,layer);}
  }
 }
 if(!layers.includes(0)||!layers.includes(1))throw Error('Abdominal source has insufficient bone or body geometry');
 const contour=fractions&&densityIsoExterior(fractions,skin,outer,[X,Y,Z],(x,y,z)=>densitySourcePoint(x*step+(step-1)/2,y*step+(step-1)/2,z*step+(step-1)/2,d.spacingMm,d.centre));
 return {positions:Float32Array.from(positions),densityRoomSkin:roomSkin?roomSkin.smooth():contour,
  densityPositioningSkin:d.region==='Lumbar spine'?contour:undefined,layers:Uint16Array.from(layers),structures:2,boneCount:1,abdomenDensity:d,registration:{region:d.region??'Abdomen',bones:['ct_density_bone'],muscles:['skin'],materials:['bone','envelope'],source:ABDOMEN_SOURCE,sourceKind:'registered-regional-density',licence:'CC BY 4.0',displayY:[-350,350]}};
}
type RoomContextMeta={version:number;frame:string;sourceCase:string;spacingMm:V;meshSha256:string;scaleMm:number;triangles:number;regions:Record<string,{densitySha256:string;centre:V}>};
const sha256=async(bytes:ArrayBuffer)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
let contextPromise:Promise<{meta:RoomContextMeta;points:Float32Array}>|null=null;
async function roomContextAsset(){
 const scoped='/anatomy/'+DENSITY_ROOM_CONTEXT_DIR+'/';
 const [info,mesh]=await Promise.all([fetch(scoped+'source.json'),fetch(scoped+'exterior.i16')]);
 if(!info.ok||!mesh.ok)throw Error('Room exterior unavailable');
 const m=await info.json() as RoomContextMeta,bytes=await mesh.arrayBuffer();
 if(m.version!==2||m.frame!==DENSITY_ROOM_CONTEXT_FRAME||m.sourceCase!=='s1397'||m.scaleMm!==.1||!Number.isInteger(m.triangles)||m.triangles<2000||m.triangles>200000||bytes.byteLength!==m.triangles*18||await sha256(bytes)!==m.meshSha256)throw Error('Room exterior integrity mismatch');
 const view=new DataView(bytes),points=new Float32Array(m.triangles*9);
 for(let i=0;i<points.length;i++)points[i]=view.getInt16(i*2,true)*m.scaleMm;
 return {meta:m,points};
}
async function contextForRegion(region:RegisteredDensityRegion,densitySha256:string,spacingMm:V){
 const {meta,points}=await (contextPromise??=roomContextAsset().catch(e=>{contextPromise=null;throw e;}));
 const r=meta.regions[densityRegionSlug(region)];
 if(!r||r.densitySha256!==densitySha256||spacingMm.some((v,i)=>v!==meta.spacingMm[i])||r.centre.length!==3||r.centre.some(v=>!Number.isFinite(v)))throw Error('Room exterior is not registered to this density pack');
 const offset=densitySourcePoint(0,0,0,spacingMm,r.centre),p=new Float32Array(points.length);
 for(let i=0;i<p.length;i+=3)for(let axis=0;axis<3;axis++)p[i+axis]=points[i+axis]+offset[axis];
 return p;
}
export async function loadAbdomenDensity(region:RegisteredDensityRegion='Abdomen'):Promise<RegionalMesh>{
 const root='/anatomy/registered-'+densityRegionSlug(region)+'/';
 const [meta,asset]=await Promise.all([fetch(root+'source.json'),fetch(root+'density.bin')]);
 if(!meta.ok||!asset.ok)throw Error('Registered abdominal density source unavailable');
 const m=await meta.json() as {dimensions:V;spacingMm:V;centre:V;sha256:string;source:string;landmarks?:unknown;sourceBounds?:{z0?:number}};
 if(m.source!==ABDOMEN_SOURCE||!m.dimensions.every(v=>Number.isInteger(v)&&v>0)||!m.spacingMm.every(v=>v>0&&Number.isFinite(v)))throw Error('Invalid abdomen source metadata');
 const bytes=await asset.arrayBuffer();
 if(bytes.byteLength!==m.dimensions.reduce((a,b)=>a*b,1)*2)throw Error('Abdominal density size mismatch');
 const hash=await sha256(bytes);
 if(hash!==m.sha256)throw Error('Abdominal density integrity mismatch');
 const hu=new Int16Array(bytes.byteLength/2),view=new DataView(bytes);for(let i=0;i<hu.length;i++)hu[i]=view.getInt16(i*2,true);
 const abdomenLandmarks=region==='Abdomen'?parseAbdomenLandmarks(m.landmarks,m.dimensions,m.sourceBounds?.z0):undefined;
 const model=densityMesh({region,hu,dimensions:m.dimensions,spacingMm:m.spacingMm,centre:m.centre,abdomenLandmarks});
 model.densityRoomContext=await contextForRegion(region,hash,m.spacingMm).catch(()=>undefined);
 return model;
}
export function abdomenRayPose(p:AbdomenPose,detX:number,detY:number,sid:number,tan:number){
 const [sx,sy,sz]=p.density.spacingMm,[cx,cy,cz]=p.density.centre;
 // Inverse of the exact visible patient transform (rotation about superior axis).
 const local=(x:number,y:number,z:number):V=>{const X=x-p.x,Z=z-p.z;return [cx-(X*p.cos+Z*p.sin)/sx,cy+(-X*p.sin+Z*p.cos)/sy,cz+(y-p.y)/sz];};
 return {a:local(detX,detY,0),b:local(0,-sid*tan,sid)};
}
/** Interpolate the registered source grid instead of tracing block-shaped
 * nearest-neighbour voxels. Edges are clamped to the acquired source bounds. */
export function sampleRegisteredHU(hu:Int16Array,nx:number,ny:number,nz:number,x:number,y:number,z:number){
 x=Math.min(nx-1,Math.max(0,x));y=Math.min(ny-1,Math.max(0,y));z=Math.min(nz-1,Math.max(0,z));
 const ix=Math.floor(x),iy=Math.floor(y),iz=Math.floor(z),row=nx,plane=nx*ny,i=(iz*ny+iy)*nx+ix;
 const dx=ix+1<nx?1:0,dy=iy+1<ny?row:0,dz=iz+1<nz?plane:0,fx=x-ix,fy=y-iy,fz=z-iz;
 const a=hu[i]+fx*(hu[i+dx]-hu[i]),b=hu[i+dy]+fx*(hu[i+dy+dx]-hu[i+dy]);
 const c=hu[i+dz]+fx*(hu[i+dz+dx]-hu[i+dz]),d=hu[i+dz+dy]+fx*(hu[i+dz+dy+dx]-hu[i+dz+dy]);
 const ab=a+fy*(b-a),cd=c+fy*(d-c);
 return ab+fz*(cd-ab);
}
// Interpolate the existing per-voxel coefficients, not a fictional material
// created by averaging HU across an abrupt boundary before classification.
// The table maps every signed 16-bit HU value to the existing clamped model.
function attenuationLookup(table:Float32Array){
 return Float32Array.from({length:65536},(_,i)=>table[Math.max(0,Math.min(4095,i-32768+1024))]);
}
function sampleAttenuation(hu:Int16Array,nx:number,ny:number,nz:number,x:number,y:number,z:number,tables:Float32Array[],sum:Float64Array){
 x=Math.min(nx-1,Math.max(0,x));y=Math.min(ny-1,Math.max(0,y));z=Math.min(nz-1,Math.max(0,z));
 const ix=Math.floor(x),iy=Math.floor(y),iz=Math.floor(z),row=nx,plane=nx*ny,i=(iz*ny+iy)*nx+ix;
 const dx=ix+1<nx?1:0,dy=iy+1<ny?row:0,dz=iz+1<nz?plane:0,fx=x-ix,fy=y-iy,fz=z-iz;
 const a=hu[i]+32768,b=hu[i+dx]+32768,c=hu[i+dy]+32768,d=hu[i+dy+dx]+32768;
 const e=hu[i+dz]+32768,f=hu[i+dz+dx]+32768,g=hu[i+dz+dy]+32768,h=hu[i+dz+dy+dx]+32768;
 if(a===b&&a===c&&a===d&&a===e&&a===f&&a===g&&a===h){
  sum[0]+=tables[0][a];sum[1]+=tables[1][a];sum[2]+=tables[2][a];return;
 }
 for(let k=0;k<3;k++){
  const s=tables[k],ab=s[a]+fx*(s[b]-s[a]),cd=s[c]+fx*(s[d]-s[c]),ef=s[e]+fx*(s[f]-s[e]),gh=s[g]+fx*(s[h]-s[g]);
  const lo=ab+fy*(cd-ab),hi=ef+fy*(gh-ef);
  sum[k]+=lo+fz*(hi-lo);
 }
}
export function projectAbdomenDensity(p:AbdomenPose,s:ElbowSettings,w:number,h:number){
 const d=p.density,[nx,ny,nz]=d.dimensions,n=w*h,mask=new Uint8Array(n),line=new Float32Array(n),signal=new Float32Array(n),sid=Math.max(700,(s.sidCm??110)*10),tan=Math.tan((s.tubeAngleDeg??0)*Math.PI/180);
 const spectrum=chestSpectrum(s.kVp),tables=spectrum.map(e=>Float32Array.from({length:4096},(_,i)=>{
  const hu=i-1024;
  // HU-to-material approximation: water-equivalent soft tissue and an
  // energy-dependent mineral component. Not a measured diagnostic spectrum.
  if(hu<=DENSITY_AIR_CUTOFF_HU)return 0;
  if(hu<0){const fat=Math.max(0,Math.min(1,-hu/100));return Math.max(0,(hu+1000)/1000)*(e.soft*(1-fat)+e.fat*fat/.95);}
  const mineral=Math.max(0,hu-100)/1000;
  return e.soft*(1+Math.min(hu,100)/1000)+mineral*Math.max(0,e.cortex-e.soft);
 }));
 // Qualify this change one registered region at a time. Spine and pelvis
 // still take the old path; there are no changes to the volume or patient.
 const mixing=d.region==='Abdomen'?tables.map(attenuationLookup):null,sum=new Float64Array(3);
 const {x0,y0,x1,y1}=detectorSampleBounds(s.field,w,h),dims=d.dimensions;
 for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
  const i=y*w+x;mask[i]=1;const {a,b}=abdomenRayPose(p,x+.5-w/2,h/2-y-.5,sid,tan),v=b.map((q,k)=>q-a[k]);
  let lo=0,hi=1;
  for(let k=0;k<3;k++){if(Math.abs(v[k])<1e-9){if(a[k]<-.5||a[k]>dims[k]-.5){hi=-1;break;}}else{const t0=(-.5-a[k])/v[k],t1=(dims[k]-.5-a[k])/v[k];lo=Math.max(lo,Math.min(t0,t1));hi=Math.min(hi,Math.max(t0,t1));}}
  if(hi>lo){
   const distance=Math.hypot(sid,x+.5-w/2,h/2-y-.5+sid*tan)*(hi-lo),steps=Math.max(1,Math.ceil(distance/2)),dt=(hi-lo)/steps,mm=distance/steps;
   let t0=0,t1=0,t2=0;
   if(mixing){
    sum.fill(0);
    for(let j=0;j<steps;j++){
     const t=lo+(j+.5)*dt;
     sampleAttenuation(d.hu,nx,ny,nz,a[0]+v[0]*t,a[1]+v[1]*t,a[2]+v[2]*t,mixing,sum);
    }
    t0=sum[0];t1=sum[1];t2=sum[2];
   }else for(let j=0;j<steps;j++){
    const t=lo+(j+.5)*dt;
    const hu=sampleRegisteredHU(d.hu,nx,ny,nz,a[0]+v[0]*t,a[1]+v[1]*t,a[2]+v[2]*t);
    const index=Math.max(0,Math.min(4095,Math.round(hu)+1024));t0+=tables[0][index];t1+=tables[1][index];t2+=tables[2][index];
   }
   const transmission=spectrum[0].weight*Math.exp(-t0*mm)+spectrum[1].weight*Math.exp(-t1*mm)+spectrum[2].weight*Math.exp(-t2*mm);
   line[i]=Math.max(0,-Math.log(Math.max(1e-12,transmission)));
  }
  signal[i]=relativeDetectorFluence(line[i],s.mAs,s.sidCm??110);
 }
 const incidentCounts=Math.max(1,14000*s.mAs/3*Math.pow(180/(s.sidCm??110),2)*Math.pow(s.kVp/100,1.5));
 const response=s.detector?simulateDetector(line,mask,w,h,{...s.detector,incidentCounts}):null;
 const displayLine=response?.displayLine??line;
 // Only the registered lateral cervical route opts into transmitted
 // scatter. AP and any other density route keep their exact display path.
 const imageLine=d.region==='Cervical spine'&&response&&s.detector?.scatterModel==='transmitted-single-scatter'&&s.detector.quantumNoise!==false
  ?smoothLateralCervicalDisplay(response,line,mask,w,h,incidentCounts*detectorPrimaryTransmission(s.detector.grid)):displayLine;
 return {width:w,height:h,surface:new Uint8ClampedArray(n*4),radiograph:processRegionalImage(d.region??'Abdomen',imageLine,line,mask,w,h,response?.expectedLine??line),lineIntegral:line,displayLine,fieldMask:mask,detectorSignal:signal,detectorResponse:response};
}
