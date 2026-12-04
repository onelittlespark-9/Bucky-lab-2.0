import {useRef,type KeyboardEvent,type PointerEvent} from 'react';
import {changeField,collimationOpen,fieldCentre,type Field} from '../core/manual-exposure';
import './CollimationOverlay.css';

const jaws=[
 {edge:'left',arrow:'←',axis:'width',sign:-1},
 {edge:'right',arrow:'→',axis:'width',sign:1},
 {edge:'top',arrow:'↑',axis:'height',sign:-1},
 {edge:'bottom',arrow:'↓',axis:'height',sign:1},
] as const;
type Jaw=typeof jaws[number];
type Drag={id:number;field:Field;x:number;y:number;unitX:number;unitY:number;jaw:Jaw|null};

export function CollimationOverlay({field,display,w,h,light,testId,onChange,scale=1}:{
 field:Field;display:Field;w:number;h:number;light:boolean;testId:string;onChange:(next:Field)=>void;scale?:number;
}){
 const surface=useRef<HTMLDivElement>(null),drag=useRef<Drag|null>(null);
 const c=fieldCentre(display),open=collimationOpen(field);
 function start(e:PointerEvent<HTMLElement>,jaw:Jaw|null){
  if(!e.isPrimary||e.button!==0||drag.current)return;
  const area=surface.current?.getBoundingClientRect();
  if(!area?.width||!area.height)return;
  e.currentTarget.setPointerCapture(e.pointerId);
  drag.current={id:e.pointerId,field,x:e.clientX,y:e.clientY,unitX:w*scale/area.width,unitY:h*scale/area.height,jaw};
 }
 function move(e:PointerEvent<HTMLDivElement>){
  const d=drag.current;
  if(!d||d.id!==e.pointerId)return;
  const dx=(e.clientX-d.x)*d.unitX,dy=(e.clientY-d.y)*d.unitY;
  if(d.jaw){
   const {axis,sign}=d.jaw,delta=axis==='width'?dx:dy;
   // Move the paired blades equally about the existing central ray.
   onChange(changeField(d.field,w,h,axis,Math.round(d.field[axis]+2*sign*delta)));
  }else{
   const centre=fieldCentre(d.field);
   onChange(changeField(changeField(d.field,w,h,'cx',centre.x+dx),w,h,'cy',centre.y+dy));
  }
 }
 function finish(e:PointerEvent<HTMLDivElement>){
  if(drag.current?.id===e.pointerId)drag.current=null;
 }
 function key(e:KeyboardEvent<HTMLButtonElement>,jaw:Jaw){
  const negative=jaw.axis==='width'?'ArrowLeft':'ArrowUp',positive=jaw.axis==='width'?'ArrowRight':'ArrowDown';
  if(![negative,positive,'Home','End'].includes(e.key))return;
  e.preventDefault();
  const max=jaw.axis==='width'?w:h,step=e.shiftKey?10:1;
  const value=e.key==='Home'?0:e.key==='End'?max:field[jaw.axis]+(e.key===positive?1:-1)*jaw.sign*step;
  onChange(changeField(field,w,h,jaw.axis,value));
 }
 // Keep touch targets separated when the jaws meet, and on-screen when an
 // aperture reaches the image border. The light outline uses true coordinates.
 const inset=(v:string)=>`clamp(22px, ${v}, calc(100% - 22px))`;
 const safeCentre=(v:number)=>`clamp(68px, ${v}%, calc(100% - 68px))`;
 const position=(jaw:Jaw)=>{
  const horizontal=jaw.axis==='width',centre=horizontal?c.x:c.y,span=display[jaw.axis];
  const boundary=centre+span/2*jaw.sign;
  const along=inset(`${jaw.sign<0?'min':'max'}(${boundary}%, calc(${safeCentre(centre)} ${jaw.sign<0?'-':'+'} 46px))`);
  return horizontal?{left:along,top:safeCentre(c.y)}:{left:safeCentre(c.x),top:along};
 };
 return <div ref={surface} className="collimation-overlay" data-testid="collimation-overlay"
   role="group" aria-label="Drag collimator jaws" aria-describedby="collimation-tip" onPointerMove={move} onPointerUp={finish}
   onPointerCancel={finish} onLostPointerCapture={finish}>
  {light&&open&&<div className="light-field collimation-light-field" data-testid={testId}
   style={{left:display.x+'%',top:display.y+'%',width:display.width+'%',height:display.height+'%'}}
   onPointerDown={e=>start(e,null)}><span className="field-glints" aria-hidden="true"/><span className="field-centre"/><span className="field-label">LIGHT FIELD</span></div>}
  {!open&&<span className="collimation-closed-centre" aria-hidden="true"
   style={{left:c.x+'%',top:c.y+'%'}}>+</span>}
  {jaws.map(jaw=><button key={jaw.edge} type="button" className={'collimator-grip collimator-'+jaw.axis}
   aria-label={`Drag ${jaw.edge} collimator jaw`} style={position(jaw)}
   onPointerDown={e=>start(e,jaw)} onKeyDown={e=>key(e,jaw)}><span aria-hidden="true">{jaw.arrow}</span></button>)}
 </div>;
}
