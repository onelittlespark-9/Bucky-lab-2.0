import {useEffect,useRef,useState} from 'react';
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {roomBeam,type RoomGeometry} from '../core/room-geometry';
import type {RoomAnatomy} from '../core/room-anatomy';

export function XrayRoom3D({geometry:g,anatomy,light,tube}:{geometry:RoomGeometry;anatomy:RoomAnatomy|null;light:boolean;tube:boolean}){
 const host=useRef<HTMLDivElement>(null);
 const resetPending=useRef(false);
 const cameraState=useRef<{position:THREE.Vector3;target:THREE.Vector3}|null>(null);
 const [failure,setFailure]=useState(false),[reset,setReset]=useState(0);
 useEffect(()=>{
  const el=host.current;if(!el)return;
  let renderer:THREE.WebGLRenderer;
  try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});}catch{setFailure(true);return;}
  setFailure(false);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.6));renderer.setClearColor(0x142335);
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  el.appendChild(renderer.domElement);renderer.domElement.dataset.testid='room-3d-canvas';
  renderer.domElement.setAttribute('aria-label','Interactive three-dimensional regional X-ray room');
  const scene=new THREE.Scene(),rig=new THREE.Group();scene.add(rig);
  const vertical=g.beam==='vertical';if(vertical)rig.rotation.x=-Math.PI/2;
  const camera=new THREE.PerspectiveCamera(42,1,.01,12);
  const controls=new OrbitControls(camera,renderer.domElement);controls.enablePan=true;controls.enableDamping=false;controls.minDistance=.15;controls.maxDistance=6;
  const m=.001,w=g.detectorWidthMm*m,h=g.detectorHeightMm*m,sid=g.sidMm*m,beam=roomBeam(g);
  const target=vertical?new THREE.Vector3(0,sid*.30,0):new THREE.Vector3(0,0,sid*.30);
  if(cameraState.current){camera.position.copy(cameraState.current.position);controls.target.copy(cameraState.current.target);}
  else{camera.position.copy(target).add(vertical?new THREE.Vector3(sid*.86,sid*.70,sid*.76):new THREE.Vector3(sid*.86,sid*.42,sid*.8));controls.target.copy(target);}
  const metal=new THREE.MeshStandardMaterial({color:0xb3bec8,roughness:.48,metalness:.22}),dark=new THREE.MeshStandardMaterial({color:0x35485b,roughness:.65}),panel=new THREE.MeshStandardMaterial({color:0x5b7186,roughness:.72});
  function box(parent:THREE.Group,x:number,y:number,z:number,sx:number,sy:number,sz:number,mat:THREE.Material){const mesh=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),mat);mesh.position.set(x,y,z);parent.add(mesh);return mesh;}
  box(rig,0,0,-.016,w+.02,h+.02,.032,metal);
  box(rig,0,0,-.046,w+(vertical?.28:.08),h+(vertical?.38:.08),.025,panel);
  box(rig,0,0,-.22,vertical?.12:.10,vertical?.15:h+.40,.33,dark);
  const source=new THREE.Vector3(0,-beam.sourceOffsetMm*m,sid);
  if(tube){
   const head=new THREE.Group();head.position.copy(source);head.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,-1),source.clone().negate().normalize());rig.add(head);
   box(head,0,0,.11,.27,.20,.17,metal);box(head,0,0,.018,.16,.14,.05,dark);
   box(head,0,0,-.01,.12,.10,.012,new THREE.MeshStandardMaterial({color:light?0xffdf7b:0x6a7886,emissive:light?0x866124:0x000000,emissiveIntensity:light?.7:0}));
   box(rig,source.x,source.y,sid+.25,.075,.075,.20,metal);
   box(rig,0,source.y+.28,sid+.34,.12,.56,.08,dark);
  }
  if(anatomy&&anatomy.positions.length){
   const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(anatomy.positions.slice(),3));geo.setAttribute('color',new THREE.BufferAttribute(anatomy.colours,3));geo.scale(m,m,m);
   if(anatomy.kind==='triangles'){geo.computeVertexNormals();rig.add(new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.85})));}
   else rig.add(new THREE.Points(geo,new THREE.PointsMaterial({vertexColors:true,size:.007,sizeAttenuation:true})));
  }
  if(light){
   const f=g.field,x0=(f.x/100-.5)*w,x1=((f.x+f.width)/100-.5)*w,y0=(.5-f.y/100)*h,y1=(.5-(f.y+f.height)/100)*h;
   const corners=[new THREE.Vector3(x0,y0,.001),new THREE.Vector3(x1,y0,.001),new THREE.Vector3(x1,y1,.001),new THREE.Vector3(x0,y1,.001)];
   const from=g.parallel?corners.map(p=>new THREE.Vector3(p.x,p.y+source.y,sid)):corners.map(()=>source);
   const rays:number[]=[];for(let i=0;i<4;i++){rays.push(...from[i].toArray(),...corners[i].toArray(),...corners[i].toArray(),...corners[(i+1)%4].toArray());}
   rays.push(...source.toArray(),0,0,0);
   const lines=new THREE.BufferGeometry();lines.setAttribute('position',new THREE.Float32BufferAttribute(rays,3));rig.add(new THREE.LineSegments(lines,new THREE.LineBasicMaterial({color:0xffdc66,transparent:true,opacity:.85})));
   const surface:number[]=[];for(let i=0;i<4;i++){const j=(i+1)%4;surface.push(...from[i].toArray(),...corners[i].toArray(),...corners[j].toArray(),...from[i].toArray(),...corners[j].toArray(),...from[j].toArray());}
   const cone=new THREE.BufferGeometry();cone.setAttribute('position',new THREE.Float32BufferAttribute(surface,3));rig.add(new THREE.Mesh(cone,new THREE.MeshBasicMaterial({color:0xffdd66,transparent:true,opacity:.075,depthWrite:false,side:THREE.DoubleSide})));
  }
  const floor=new THREE.GridHelper(4,16,0x506277,0x293e51);floor.position.y=vertical?-.46:-h/2-.26;scene.add(floor);
  scene.add(new THREE.HemisphereLight(0xf0f5ff,0x607080,2.1));const key=new THREE.DirectionalLight(0xffffff,2.4);key.position.set(1,2,2);scene.add(key);
  const draw=()=>{renderer.render(scene,camera);renderer.domElement.dataset.rendered='true';};
  const resize=()=>{const width=Math.max(1,el.clientWidth),height=Math.max(1,el.clientHeight);renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();draw();};
  const observer=new ResizeObserver(resize);observer.observe(el);controls.addEventListener('change',draw);controls.update();resize();
  return()=>{if(resetPending.current){cameraState.current=null;resetPending.current=false;}else cameraState.current={position:camera.position.clone(),target:controls.target.clone()};observer.disconnect();controls.dispose();scene.traverse(obj=>{if(obj instanceof THREE.Mesh||obj instanceof THREE.Points||obj instanceof THREE.LineSegments||obj instanceof THREE.GridHelper){obj.geometry.dispose();const mats=Array.isArray(obj.material)?obj.material:[obj.material];for(const mat of mats)mat.dispose();}});renderer.dispose();renderer.domElement.remove();};
 },[g.sidMm,g.detectorWidthMm,g.detectorHeightMm,g.tubeAngleDeg,g.sourceDistanceMm,g.beam,g.parallel,g.field.x,g.field.y,g.field.width,g.field.height,anatomy,light,tube,reset]);
 return <div data-testid="room-3d" className="room-3d"><div ref={host} style={{height:280,width:'100%',touchAction:'none'}}/>{failure?<p role="status">3D rendering is unavailable on this device. Use the tube’s-eye or equipment view.</p>:<div className="room-equipment-caption"><span>Drag to orbit · pinch or scroll to zoom</span><button type="button" onClick={()=>{resetPending.current=true;setReset(v=>v+1)}}>Reset camera</button></div>}</div>;
}
