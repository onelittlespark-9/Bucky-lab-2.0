// Private Vite development fixture. Not imported by the application.
import {useEffect,useMemo,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {XrayRoom3D} from '../../src/components/XrayRoom3D';
import {renderRoomSurface} from '../../src/core/room-surface-projection';
import type {RoomGeometry} from '../../src/core/room-geometry';
import type {RoomAnatomy} from '../../src/core/room-anatomy';

const selected=Number(new URLSearchParams(location.search).get('angle'));
const angle=[0,18,-18,35,-35].includes(selected)?selected:0;
const geometry:RoomGeometry={sidMm:1100,sourceDistanceMm:1100,tubeAngleDeg:0,detectorWidthMm:350,detectorHeightMm:430,beam:'vertical',field:{x:0,y:0,width:100,height:100}};
async function data(part:'positions'|'normals'){
 const r=await fetch('./data/'+angle+'-'+part+'.f32');
 const buffer=await r.arrayBuffer();
 if(!r.ok||buffer.byteLength!==302326*9*4)throw Error('Generate the reviewed compact fixture before opening this page');
 return new Float32Array(buffer);
}
function Trial({geometry,mesh,opticalNormals}:{geometry:RoomGeometry;mesh:RoomAnatomy;opticalNormals:Float32Array}){
 const [transfer,setTransfer]=useState(false);
 const canvas=useRef<HTMLCanvasElement>(null);
 const anatomy=useMemo(()=>!transfer?mesh:{...mesh,skin:{...mesh.skin!,opticalNormals}},[transfer,mesh,opticalNormals]);
 useEffect(()=>{
  const eye=renderRoomSurface(anatomy,geometry);
  canvas.current!.getContext('2d')!.putImageData(new ImageData(Uint8ClampedArray.from(eye.data),eye.width,eye.height),0,0);
  canvas.current!.dataset.variant=transfer?'source':'default';
 },[anatomy,geometry,transfer]);
 return <main><button onClick={()=>setTransfer(!transfer)}>{transfer?'Use compact normals':'Use source normals'}</button>
  <XrayRoom3D geometry={geometry} anatomy={anatomy} light={false} tube={false} fitAnatomy/>
  <canvas ref={canvas} width={350} height={430} data-testid="native-eye" style={{maxWidth:'100%'}}/>
 </main>;
}
const page=createRoot(document.getElementById('root')!);
Promise.all([data('positions'),data('normals')]).then(([positions,normals])=>{
 if(positions.length!==normals.length)throw Error('Mismatched optical geometry');
 const colours=new Float32Array(positions.length);
 for(let i=0;i<colours.length;i+=3){colours[i]=.85;colours[i+1]=.66;colours[i+2]=.53;}
 const mesh:RoomAnatomy={kind:'triangles',positions:new Float32Array(0),colours:new Float32Array(0),skin:{positions,colours,opacity:1}};
 page.render(<Trial geometry={geometry} mesh={mesh} opticalNormals={normals}/>);
}).catch(e=>{page.render(<pre role="alert">{String(e)}</pre>);throw e;});
