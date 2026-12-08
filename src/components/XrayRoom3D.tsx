import {useEffect,useMemo,useRef,useState,type PointerEvent} from 'react';
import {detectorHousing,fieldGeometry,roomTabletop,type RoomGeometry} from '../core/room-geometry';
import type {RoomAnatomy} from '../core/room-anatomy';
import {patientSurfaceTone} from '../core/patient-surface-tone';
import {roomSurfaceNormals} from '../core/room-surface-normals';

type V=[number,number,number];
type Camera={azimuth:number;elevation:number;zoom:number;focus:boolean;fullSurface?:boolean};
// Keep the CSS camera and pointer coordinates unchanged. A bounded 2×
// backing canvas gives four depth-tested samples per logical pixel even
// when devicePixelRatio is 1, instead of magnifying jagged skin edges.
const stillSamples=2;
type Glint={x:number;y:number;phase:number;period:number;accent:boolean};
const initialCamera:Camera={azimuth:36,elevation:24,zoom:1,focus:true};
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
const sub=(a:V,b:V):V=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(a:V,b:V):V=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a:V,b:V)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const unit=(a:V):V=>{const n=Math.hypot(...a)||1;return [a[0]/n,a[1]/n,a[2]/n]};
type Face={p:V[];colour:V;anatomy?:boolean};
const boxFaces=[[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]];
function box(faces:Face[],centre:V,size:V,colour:V,transform:(p:V)=>V=p=>p){
 const vertices:V[]=Array.from({length:8},(_,i)=>transform([centre[0]+((i&1)?.5:-.5)*size[0],centre[1]+((i&2)?.5:-.5)*size[1],centre[2]+((i&4)?.5:-.5)*size[2]]));
 for(const q of boxFaces)for(const ids of [[q[0],q[1],q[2]],[q[0],q[2],q[3]]])faces.push({p:ids.map(i=>vertices[i]),colour});
}
function equipment(g:RoomGeometry,tube:boolean,light:boolean,source:V,context:boolean){
 const faces:Face[]=[],h=g.detectorHeightMm,sid=g.sidMm,vertical=g.beam==='vertical';
 const metal:V=[.78,.82,.85],dark:V=[.20,.27,.34],panel:V=[.42,.51,.59];
 const housing=detectorHousing(g);
 box(faces,housing.centre,housing.size,metal);
 const table=roomTabletop(g,context);
 box(faces,table.centre,table.size,panel);
 box(faces,[0,0,-178],[vertical?150:100,vertical?150:h+300,260],dark);
 if(tube){
  const forward=unit(source),right:V=[1,0,0],up=unit(cross(forward,right));
  const local=(p:V):V=>[source[0]+right[0]*p[0]+up[0]*p[1]+forward[0]*p[2],source[1]+right[1]*p[0]+up[1]*p[1]+forward[1]*p[2],source[2]+right[2]*p[0]+up[2]*p[1]+forward[2]*p[2]];
  box(faces,[0,0,105],[240,180,150],metal,local);
  box(faces,[0,0,17],[160,130,50],dark,local);
  box(faces,[0,0,-9],[115,90,10],light?[.95,.98,1]:panel,local);
  box(faces,[0,source[1],sid+205],[72,72,115],metal);
  box(faces,[0,source[1]+155,sid+275],[105,310,70],dark);
 }
 return {faces,source};
}
type Bounds={lo:V;hi:V};
function anatomyBounds(anatomy:RoomAnatomy|null):Bounds|null{
 const lo:V=[Infinity,Infinity,Infinity],hi:V=[-Infinity,-Infinity,-Infinity];
 for(const coords of [anatomy?.positions,anatomy?.skin?.positions]){
  if(!coords)continue;
  for(let i=0;i<coords.length;i+=3)for(let k=0;k<3;k++){
   lo[k]=Math.min(lo[k],coords[i+k]);hi[k]=Math.max(hi[k],coords[i+k]);
  }
 }
 return Number.isFinite(lo[0])?{lo,hi}:null;
}
function framePoints(g:RoomGeometry,bounds:Bounds){
 const points:V[]=[];
 for(const x of [bounds.lo[0],bounds.hi[0]])for(const y of [bounds.lo[1],bounds.hi[1]])for(const z of [bounds.lo[2],bounds.hi[2]])points.push([x,y,z]);
 // Keep the receptor in frame too; a camera fit must not move the Bucky.
 const {centre,size}=detectorHousing(g);
 for(const sx of [-.5,.5])for(const sy of [-.5,.5])for(const sz of [-.5,.5])
  points.push([centre[0]+sx*size[0],centre[1]+sy*size[1],centre[2]+sz*size[2]]);
 return points;
}
// Software depth-buffered triangle rendering avoids WebGL context exhaustion on mobile.
// Geometry is in the acquisition coordinate frame, not a separate visual mannequin.
function render(canvas:HTMLCanvasElement,g:RoomGeometry,anatomy:RoomAnatomy|null,light:boolean,tube:boolean,cam:Camera,bounds:Bounds|null,skinNormals:Float32Array|null,context:boolean,roomSamples:number){
 const ctx=canvas.getContext('2d');if(!ctx)return [];
 const glints:Glint[]=[];
 const W=canvas.width,H=canvas.height,n=W*H,image=ctx.createImageData(W,H),pixels=image.data,depth=new Float32Array(n).fill(-Infinity),tags=new Uint8Array(n);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=(y*W+x)*4;pixels[i]=17+Math.round(10*(1-y/H));pixels[i+1]=28+Math.round(11*(1-y/H));pixels[i+2]=42+Math.round(14*(1-y/H));pixels[i+3]=255;}
 const world=(p:V):V=>g.beam==='vertical'?[p[0],p[2],-p[1]]:p;
 let target=world([0,0,cam.focus?Math.min(120,g.sidMm*.1):g.sidMm*.43]);
 const az=cam.azimuth*Math.PI/180,el=cam.elevation*Math.PI/180;
 const view:V=[Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el)],right=unit(cross([0,1,0],view)),up=unit(cross(view,right));
 const span=cam.focus?Math.max(g.detectorWidthMm,g.detectorHeightMm)*1.85:Math.max(g.sidMm*1.38,g.detectorWidthMm*2,g.detectorHeightMm*2);
 let scale=Math.min(W,H)/span;
 const frame=bounds&&cam.focus?framePoints(g,bounds).map(world):null;
 if(frame){
  const xs=frame.map(p=>dot(p,right)),ys=frame.map(p=>dot(p,up));
  const left=Math.min(...xs),rightEdge=Math.max(...xs),bottom=Math.min(...ys),top=Math.max(...ys);
  const u=(left+rightEdge)/2-dot(target,right),v=(bottom+top)/2-dot(target,up);
  target=[target[0]+right[0]*u+up[0]*v,target[1]+right[1]*u+up[1]*v,target[2]+right[2]*u+up[2]*v];
  scale=Math.min(W*.88/Math.max(1,rightEdge-left),H*.88/Math.max(1,top-bottom));
 }
 scale*=cam.zoom;
 const project=(p:V):V=>{const v=sub(world(p),target);return [W*.5+dot(v,right)*scale,H*.50-dot(v,up)*scale,dot(v,view)]};
 if(frame&&bounds){
  const padding=frame.map(p=>{
   const d=sub(p,target),x=W*.5+dot(d,right)*scale,y=H*.5-dot(d,up)*scale;
   return Math.min(x,y,W-x,H-y);
  });
  canvas.dataset.fittedFramePaddingPx=(Math.min(...padding)/roomSamples).toFixed(2);
  canvas.dataset.fittedAnatomyTopMm=bounds.hi[1].toFixed(2);
  canvas.dataset.fittedAnatomyBottomMm=bounds.lo[1].toFixed(2);
 }else{
  delete canvas.dataset.fittedFramePaddingPx;
  delete canvas.dataset.fittedAnatomyTopMm;
  delete canvas.dataset.fittedAnatomyBottomMm;
 }
 const beam=fieldGeometry(g);
 const skinDepth=new Float32Array(n).fill(-Infinity),skinPixels=new Uint8ClampedArray(n*3);
 const keyLight=unit([-.3,.8,.6]);
 const tri=(a:V,b:V,c:V,colour:V,isAnatomy:boolean,skinOffset?:number)=>{
  const A=project(a),B=project(b),C=project(c),det=(B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0]);if(Math.abs(det)<.0001)return;
  const x0=Math.max(0,Math.floor(Math.min(A[0],B[0],C[0]))),x1=Math.min(W-1,Math.ceil(Math.max(A[0],B[0],C[0]))),y0=Math.max(0,Math.floor(Math.min(A[1],B[1],C[1]))),y1=Math.min(H-1,Math.ceil(Math.max(A[1],B[1],C[1])));
  if(x0>x1||y0>y1)return;
  const normal=unit(cross(sub(world(b),world(a)),sub(world(c),world(a)))),shade=.48+.52*Math.abs(dot(normal,keyLight));
  const vertexLight=(i:number)=>{
   if(!skinNormals)return shade;
   const n:V=[skinNormals[i],skinNormals[i+1],skinNormals[i+2]];
   // Some envelopes are wound inside-out. Use the same two-sided light
   // at all shared corners, even along the limb silhouette.
   if(n[0]===0&&n[1]===0&&n[2]===0)return shade;
   return patientSurfaceTone(dot(world(n),keyLight));
  };
  const lightA=skinOffset===undefined?0:vertexLight(skinOffset);
  const lightB=skinOffset===undefined?0:vertexLight(skinOffset+3);
  const lightC=skinOffset===undefined?0:vertexLight(skinOffset+6);
  const red=Math.round(colour[0]*255*shade),green=Math.round(colour[1]*255*shade),blue=Math.round(colour[2]*255*shade);
  const inverse=1/det,bx=B[0]-A[0],by=B[1]-A[1],cx=C[0]-A[0],cy=C[1]-A[1];
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
   const dx=x+.5-A[0],dy=y+.5-A[1],u=(dx*cy-dy*cx)*inverse,v=(bx*dy-by*dx)*inverse;
   if(u<0||v<0||u+v>1)continue;const z=A[2]+u*(B[2]-A[2])+v*(C[2]-A[2]),i=y*W+x;
   if(skinOffset!==undefined){
    if(z>skinDepth[i]){
     const diffuse=255*(lightA+u*(lightB-lightA)+v*(lightC-lightA));
     skinDepth[i]=z;skinPixels[i*3]=colour[0]*diffuse;skinPixels[i*3+1]=colour[1]*diffuse;skinPixels[i*3+2]=colour[2]*diffuse;
    }
    continue;
   }
   if(z<=depth[i])continue;depth[i]=z;tags[i]=isAnatomy?1:0;pixels[i*4]=red;pixels[i*4+1]=green;pixels[i*4+2]=blue;
  }
 };
 const {faces}=equipment(g,tube,light,beam.source,context);
 for(const f of faces)tri(f.p[0],f.p[1],f.p[2],f.colour,false);
 if(anatomy?.kind==='triangles'){
  const p=anatomy.positions,c=anatomy.colours;
  for(let i=0;i+8<p.length;i+=9)tri([p[i],p[i+1],p[i+2]],[p[i+3],p[i+4],p[i+5]],[p[i+6],p[i+7],p[i+8]],[c[i],c[i+1],c[i+2]],true);
 }
 if(anatomy?.skin&&anatomy.skin.opacity>0){
  const {positions:p,colours:c,opacity}=anatomy.skin;
  for(let i=0;i+8<p.length;i+=9)tri([p[i],p[i+1],p[i+2]],[p[i+3],p[i+4],p[i+5]],[p[i+6],p[i+7],p[i+8]],[c[i],c[i+1],c[i+2]],true,i);
  for(let i=0;i<n;i++)if(Number.isFinite(skinDepth[i])&&skinDepth[i]>=depth[i]){tags[i]=1;depth[i]=skinDepth[i];for(let j=0;j<3;j++)pixels[i*4+j]=Math.round(pixels[i*4+j]*(1-opacity)+skinPixels[i*3+j]*opacity);}
 }
 // Recover the visible surface point from the orthographic room camera.
 // Apply light only where that point lies inside the acquisition beam.
 let illuminated=0;
 if(light)for(let i=0;i<n;i++){
  if(!Number.isFinite(depth[i]))continue;
  const u=(i%W+.5-W*.5)/scale,v=(H*.5-Math.floor(i/W)-.5)/scale,d=depth[i];
  const wx=target[0]+right[0]*u+up[0]*v+view[0]*d;
  const wy=target[1]+right[1]*u+up[1]*v+view[1]*d;
  const wz=target[2]+right[2]*u+up[2]*v+view[2]*d;
  const [rx,ry,rz]=g.beam==='vertical'?[wx,-wz,wy]:[wx,wy,wz];
  const receptor=!tags[i]&&Math.abs(rz)<.015&&Math.abs(rx)<=g.detectorWidthMm/2&&Math.abs(ry)<=g.detectorHeightMm/2;
  if((!tags[i]&&!receptor)||!beam.containsPoint(rx,ry,receptor?0:rz))continue;
  illuminated++;
  const wash=receptor?.50:.46;
  pixels[i*4]=pixels[i*4]*(1-wash)+248*wash;
  pixels[i*4+1]=pixels[i*4+1]*(1-wash)+251*wash;
  pixels[i*4+2]=pixels[i*4+2]*(1-wash)+255*wash;
 }
 canvas.dataset.illuminatedPixels=String(Math.round(illuminated/roomSamples**2));
 ctx.putImageData(image,0,0);
 if(light){
  const corners=beam.corners,origins=corners.map(beam.rayOrigin);
  const line=(a:V,b:V)=>{const A=project(a),B=project(b);ctx.moveTo(A[0],A[1]);ctx.lineTo(B[0],B[1]);};
  for(let i=0;i<4;i++){const j=(i+1)%4,A=project(origins[i]),B=project(corners[i]),C=project(corners[j]),D=project(origins[j]);ctx.beginPath();ctx.moveTo(A[0],A[1]);ctx.lineTo(B[0],B[1]);ctx.lineTo(C[0],C[1]);ctx.lineTo(D[0],D[1]);ctx.closePath();ctx.fillStyle='rgba(240,248,255,.08)';ctx.fill();}
  ctx.beginPath();
  for(let i=0;i<4;i++){line(origins[i],corners[i]);line(corners[i],corners[(i+1)%4]);}
  ctx.strokeStyle='rgba(223,241,255,.22)';ctx.lineWidth=4*roomSamples;ctx.stroke();
  ctx.strokeStyle='rgba(245,251,255,.83)';ctx.lineWidth=1.2*roomSamples;ctx.stroke();
  // Cache the visible particle locations after depth testing. Animate them on
  // a separate layer, without rerasterizing the patient or changing acquisition.
  const random=(n:number)=>{const s=Math.sin(n*127.1+83.7)*43758.5453;return s-Math.floor(s)};
  const [,right,bottom]=corners,[left,top]=corners[0];
  for(let n=0;n<38;n++){
   const target:V=[left+(right[0]-left)*random(n*3),top+(bottom[1]-top)*random(n*3+1),0];
   const start=beam.rayOrigin(target),t=.08+.82*random(n*3+2);
   const [x,y,z]=project([target[0]+t*(start[0]-target[0]),target[1]+t*(start[1]-target[1]),t*start[2]]);
   if(x<2*roomSamples||y<2*roomSamples||x>=W-2*roomSamples||y>=H-2*roomSamples||z<depth[Math.floor(y)*W+Math.floor(x)])continue;
   glints.push({x,y,phase:random(1000+n),period:1350+1500*random(1100+n),accent:n%4===0});
  }
  ctx.lineWidth=roomSamples;
  ctx.strokeStyle='rgba(235,247,255,.65)';ctx.setLineDash([4*roomSamples,4*roomSamples]);ctx.beginPath();line(beam.rayOrigin(beam.centre),beam.centre);ctx.stroke();ctx.setLineDash([]);
 }
 let count=0;for(const t of tags)count+=t;
 canvas.dataset.anatomyPixels=String(Math.round(count/roomSamples**2));canvas.dataset.rendered='true';canvas.dataset.renderer='software-3d';
 return glints;
}
function twinkle(ctx:CanvasRenderingContext2D,glints:Glint[],ms:number,reduced:boolean,samples:number){
 ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height);
 for(const {x,y,phase,period,accent} of glints){
  const p=(ms/period+phase)%1;
  const peak=reduced?.40:Math.pow(Math.sin(Math.PI*p),7);
  const r=(.55+(accent?1.15:.67)*peak)*samples;
  ctx.globalAlpha=.12+.82*peak;
  ctx.fillStyle='#fff';
  if(accent&&peak>.37){
   const arm=r*3;
   ctx.beginPath();
   ctx.moveTo(x-arm,y);ctx.lineTo(x,y-r*.52);ctx.lineTo(x,y-arm);ctx.lineTo(x+r*.52,y);
   ctx.lineTo(x+arm,y);ctx.lineTo(x,y+r*.52);ctx.lineTo(x,y+arm);ctx.lineTo(x-r*.52,y);
   ctx.closePath();ctx.fill();
  }
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
 }
 ctx.globalAlpha=1;
}
export function XrayRoom3D({geometry:g,anatomy,light,tube,fitAnatomy=false,context=false,fullPatientSurface=false}:{geometry:RoomGeometry;anatomy:RoomAnatomy|null;light:boolean;tube:boolean;fitAnatomy?:boolean;context?:boolean;fullPatientSurface?:boolean}){
 const canvas=useRef<HTMLCanvasElement>(null),sparkles=useRef<HTMLCanvasElement>(null),host=useRef<HTMLDivElement>(null);
 const [cam,setCam]=useState<Camera>(initialCamera),[size,setSize]=useState({width:460,height:320});
 const contextualCamera:Camera=context&&g.beam==='vertical'?{...initialCamera,azimuth:127,elevation:47}:initialCamera;
 const initialized=useRef(false);
 useEffect(()=>{if(context&&!initialized.current){initialized.current=true;setCam(contextualCamera);}},[context,g.beam]);
 const fit=fitAnatomy||(fullPatientSurface&&!!cam.fullSurface);
 const bounds=useMemo(()=>fit?anatomyBounds(anatomy):null,[fit,anatomy]);
 const skin=anatomy?.skin?.positions;
 const opticalNormals=anatomy?.skin?.opticalNormals;
 const skinNormals=useMemo(()=>skin?(opticalNormals?.length===skin.length?opticalNormals:roomSurfaceNormals(skin)):null,[skin,opticalNormals]);
 const drag=useRef<{x:number;y:number;az:number;el:number}|null>(null);
 const [orbiting,setOrbiting]=useState(false),roomSamples=orbiting?1:stillSamples;
 useEffect(()=>{const el=host.current;if(!el)return;const resize=()=>{const width=Math.max(1,Math.min(720,Math.round(el.clientWidth)));setSize(s=>s.width===width?s:{width,height:Math.round(clamp(width*.79,280,420))})};const observer=new ResizeObserver(resize);observer.observe(el);resize();return()=>observer.disconnect()},[]);
 useEffect(()=>{
  const c=canvas.current,layer=sparkles.current?.getContext('2d');if(!c)return;
  let frame=0,glints:Glint[]=[];
  const media=window.matchMedia('(prefers-reduced-motion: reduce)');
  const paint=(ms:number)=>{
   if(!layer)return;
   twinkle(layer,glints,ms,media.matches,roomSamples);
   if(glints.length&&!media.matches)frame=requestAnimationFrame(paint);
  };
  const refresh=()=>{cancelAnimationFrame(frame);paint(performance.now())};
  frame=requestAnimationFrame(ms=>{glints=render(c,g,anatomy,light,tube,cam,bounds,skinNormals,context,roomSamples);paint(ms)});
  media.addEventListener('change',refresh);
  return()=>{cancelAnimationFrame(frame);media.removeEventListener('change',refresh)};
 },[g.sidMm,g.detectorWidthMm,g.detectorHeightMm,g.tubeAngleDeg,g.sourceDistanceMm,g.beam,g.parallel,g.field.x,g.field.y,g.field.width,g.field.height,anatomy,light,tube,cam,size,bounds,skinNormals,context,roomSamples]);
 function start(e:PointerEvent<HTMLCanvasElement>){e.currentTarget.setPointerCapture(e.pointerId);drag.current={x:e.clientX,y:e.clientY,az:cam.azimuth,el:cam.elevation};setOrbiting(true);}
 function finish(){drag.current=null;setOrbiting(false);}
 function move(e:PointerEvent<HTMLCanvasElement>){const d=drag.current;if(d)setCam(s=>({...s,azimuth:d.az+(e.clientX-d.x)*.45,elevation:clamp(d.el-(e.clientY-d.y)*.45,-75,80)}));}
 return <div data-testid="room-3d" className="room-3d"><div ref={host} style={{width:'100%',touchAction:'none',position:'relative'}}>
 <canvas ref={canvas} width={size.width*roomSamples} height={size.height*roomSamples} data-testid="room-3d-canvas" aria-label="Interactive three-dimensional regional X-ray room" style={{display:'block',width:'100%',height:'auto',touchAction:'none',borderRadius:8}} onPointerDown={start} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}/>
 <canvas ref={sparkles} width={size.width*roomSamples} height={size.height*roomSamples} data-testid="room-3d-glints" aria-hidden="true" style={{position:'absolute',inset:0,width:'100%',height:'100%',pointerEvents:'none'}}/>
 </div><div className="room-toolbar room-view-controls"><button type="button" aria-pressed={!cam.focus} onClick={()=>setCam({...initialCamera,focus:false})}>Room overview</button><button type="button" aria-pressed={cam.focus&&!(fullPatientSurface&&cam.fullSurface)} onClick={()=>setCam({...contextualCamera,focus:true,elevation:context?contextualCamera.elevation:34})}>Focus anatomy</button>{fullPatientSurface&&<button type="button" aria-pressed={!!cam.fullSurface} onClick={()=>setCam({...cam,focus:true,fullSurface:true,zoom:1})}>Full patient surface</button>}<button type="button" onClick={()=>setCam(s=>({...s,zoom:clamp(s.zoom*1.2,.5,3)}))}>Zoom in</button><button type="button" onClick={()=>setCam(s=>({...s,zoom:clamp(s.zoom/1.2,.5,3)}))}>Zoom out</button></div><small>Drag to orbit · zoom or focus without changing acquisition geometry.{context?' The preview includes surrounding anatomy from the same scan. Only the selected region is exposed.':''}{fullPatientSurface?' Full patient surface fits the same rigid skin already used in the simulation. The opening of the beam and acquired image are unchanged.':''}</small></div>;
}
