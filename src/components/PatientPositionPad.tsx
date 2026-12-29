import {useRef,type PointerEvent,type RefObject} from 'react';
import {clamp} from '../core/manual-exposure';
import './PatientPositionPad.css';

type Props={viewport:RefObject<HTMLCanvasElement|null>;x:number;y:number;w:number;h:number;scale?:number;yDirection:1|-1;yLimit?:number;onChange:(x:number,y:number)=>void};
export function PatientPositionPad({viewport,x,y,w,h,scale=1,yDirection,yLimit=100,onChange}:Props){
 const gesture=useRef<{id:number;clientX:number;clientY:number;x:number;y:number;unitX:number;unitY:number}|null>(null);
 function set(px:number,py:number){onChange(clamp(Math.round(px),-100,100),clamp(Math.round(py),-yLimit,yLimit));}
 function move(e:PointerEvent<HTMLButtonElement>){
  const g=gesture.current;if(!g||g.id!==e.pointerId)return;
  set(g.x+(e.clientX-g.clientX)*g.unitX,g.y+(e.clientY-g.clientY)*g.unitY*yDirection);
 }
 return <div className="patient-position-tools" data-testid="patient-position-tools">
  <button type="button" className="patient-position-pad" data-testid="patient-position-pad" aria-label="Move anatomy" aria-describedby="patient-position-tip"
   onPointerDown={e=>{if(e.button!==0||gesture.current)return;const rect=viewport.current?.getBoundingClientRect();if(!rect?.width||!rect.height)return;gesture.current={id:e.pointerId,clientX:e.clientX,clientY:e.clientY,x,y,unitX:w*scale/rect.width,unitY:h*scale/rect.height};e.currentTarget.setPointerCapture(e.pointerId)}}
   onPointerMove={move}
   onPointerUp={e=>{move(e);if(gesture.current?.id===e.pointerId)gesture.current=null}}
   onPointerCancel={e=>{if(gesture.current?.id===e.pointerId)gesture.current=null}}
   onLostPointerCapture={e=>{if(gesture.current?.id===e.pointerId)gesture.current=null}}
   onKeyDown={e=>{const n=e.shiftKey?10:2;const delta:Record<string,[number,number]>={ArrowLeft:[-n,0],ArrowRight:[n,0],ArrowUp:[0,-n*yDirection],ArrowDown:[0,n*yDirection]};const d=delta[e.key];if(d){e.preventDefault();set(x+d[0],y+d[1])}}}>
   <span aria-hidden="true">↔</span><strong>Move anatomy</strong><span aria-hidden="true">↕</span>
  </button>
  <div><div className="patient-nudges" aria-label="Patient movement buttons">
  <button type="button" aria-label="Move anatomy left" onClick={()=>set(x-5,y)}>←</button>
  <button type="button" aria-label="Move anatomy up" onClick={()=>set(x,y-5*yDirection)}>↑</button>
  <button type="button" aria-label="Move anatomy down" onClick={()=>set(x,y+5*yDirection)}>↓</button>
  <button type="button" aria-label="Move anatomy right" onClick={()=>set(x+5,y)}>→</button>
 </div><small id="patient-position-tip">Drag the blue control to move the patient. The light field stays in place. Arrow keys also move the anatomy.</small><output aria-label="Patient position coordinates">{x} / {y} mm</output></div>
 </div>;
}
