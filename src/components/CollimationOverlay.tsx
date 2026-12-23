import {useRef,type PointerEvent} from 'react';
import {changeField,collimationOpen,fieldCentre,type Field} from '../core/manual-exposure';
import {moveCollimationEdges} from '../core/collimation-edges';
import './CollimationOverlay.css';

type Point={x:number;y:number};
type Gesture={
 field:Field;unitX:number;unitY:number;origin:Point;
 kind:'pan'|'resize'|'stretch';edges:Point;
};

const separation=(a:Point,b:Point)=>({x:Math.abs(a.x-b.x),y:Math.abs(a.y-b.y)});
const precise=(delta:number)=>Math.abs(delta)<5?0:delta;
const grips=[
 {id:'left',x:-1,y:0},{id:'right',x:1,y:0},{id:'top',x:0,y:-1},
 {id:'bottom',x:0,y:1},{id:'corner',x:1,y:1},{id:'top-left',x:-1,y:-1},{id:'top-right',x:1,y:-1},{id:'bottom-left',x:-1,y:1},
] as const;
const gripPosition=(centre:number,half:number,direction:number,open=false)=>direction===0
 ? `clamp(22px, ${centre}%, calc(100% - 22px))`
 : open ? `clamp(6px, ${centre+direction*half}%, calc(100% - 6px))`
 : `clamp(22px, ${direction<0?'min':'max'}(${centre+direction*half}%, calc(${centre}% ${direction<0?'-':'+'} 46px)), calc(100% - 22px))`;
const stars=[[8,17],[17,62],[23,35],[31,83],[38,20],[43,68],[51,30],[57,88],[62,14],[68,58],[75,37],[81,78],[87,25],[93,54]];

export function CollimationOverlay({field,display,w,h,light,testId,onChange,scale=1}:{
 field:Field;display:Field;w:number;h:number;light:boolean;testId:string;onChange:(next:Field)=>void;scale?:number;
}){
 const fingers=useRef(new Map<number,Point>()),gesture=useRef<Gesture|null>(null),latest=useRef(field);
 const c=fieldCentre(display),open=collimationOpen(field);
 const box={left:display.x+'%',top:display.y+'%',width:display.width+'%',height:display.height+'%'};
 // Only the light field and jaw controls take over native touch. The
 // surrounding room remains a place to scroll, including on a phone.
 const slop=open?14:22;
 const hitEdge=(v:number)=>`max(0px, calc(${v}% - ${slop}px))`;
 const hit={left:hitEdge(display.x),top:hitEdge(display.y),
   right:hitEdge(100-display.x-display.width),bottom:hitEdge(100-display.y-display.height)};

 function down(e:PointerEvent<HTMLDivElement>){
  const points=fingers.current,touch=e.pointerType==='touch';
  if(e.button!==0||points.size>=2||(!touch&&points.size))return;
  const area=e.currentTarget.getBoundingClientRect();
  if(!area.width||!area.height)return;
  if(!points.size)latest.current=field;
  const p={x:e.clientX,y:e.clientY};
  points.set(e.pointerId,p);
  e.currentTarget.setPointerCapture(e.pointerId);
  const unitX=w*scale/area.width,unitY=h*scale/area.height;
  // Measure changes in separation, not ratios, so a fully closed field
  // can be opened and either pair of shutters can reach exactly zero.
  if(points.size===2){
   gesture.current={field:latest.current,unitX,unitY,kind:'stretch',origin:separation(...[...points.values()] as [Point,Point]),edges:{x:0,y:0}};
   return;
  }
  const x=p.x-area.left,y=p.y-area.top;
  const left=display.x*.01*area.width,right=(display.x+display.width)*.01*area.width;
  const top=display.y*.01*area.height,bottom=(display.y+display.height)*.01*area.height;
  const inside=x>=left&&x<=right&&y>=top&&y<=bottom;
  const handle=e.target instanceof Element?e.target.closest<HTMLElement>('[data-collimation-grip]')?.dataset.collimationGrip:undefined;
  const grip=grips.find(g=>g.id===handle);
  // Reserve only a narrow band inside the border for resizing. Large
  // transparent touch targets must not swallow the draggable interior
  // of a small starter field. Retain the outboard grips when fully shut.
  const inset=Math.min(12,(right-left)/4,(bottom-top)/4);
  const edge=(p:number,lo:number,hi:number,tolerance:number)=>hi-lo>1&&Math.min(Math.abs(p-lo),Math.abs(p-hi))<=tolerance?(Math.abs(p-lo)<Math.abs(p-hi)?-1:1):0;
  const tolerance=inside?inset:18;
  const border={x:y>=top-14&&y<=bottom+14?edge(x,left,right,tolerance):0,y:x>=left-14&&x<=right+14?edge(y,top,bottom,tolerance):0};
  const edges=open?(inside?border:grip??border):grip??border;
  const kind=edges.x||edges.y?'resize':(open&&inside)||handle==='centre'?'pan':null;
  gesture.current=kind?{field,unitX,unitY,origin:p,kind,edges}:null;
 }
 function move(e:PointerEvent<HTMLDivElement>){
  const points=fingers.current,d=gesture.current;
  if(!points.has(e.pointerId))return;
  const p={x:e.clientX,y:e.clientY};
  points.set(e.pointerId,p);
  if(!d)return;
  const edit=(f:Field,key:'width'|'height'|'cx'|'cy',v:number)=>changeField(f,w,h,key,Math.round(v));
  let next=d.field;
  if(d.kind==='stretch'){
   const [a,b]=points.values();if(!a||!b)return;
   const span=separation(a,b);
   next=edit(edit(next,'width',next.width+precise(span.x-d.origin.x)*d.unitX),'height',next.height+precise(span.y-d.origin.y)*d.unitY);
  }else{
   const dx=(p.x-d.origin.x)*d.unitX,dy=(p.y-d.origin.y)*d.unitY;
   if(d.kind==='pan'){
    const centre=fieldCentre(next);
    next=edit(edit(next,'cx',centre.x+dx),'cy',centre.y+dy);
   }else{
    next=moveCollimationEdges(next,w,h,d.edges,dx,dy);
   }
  }
  const old=latest.current;
  if(next.x!==old.x||next.y!==old.y||next.width!==old.width||next.height!==old.height){
   latest.current=next;onChange(next);
  }
 }
 function up(e:PointerEvent<HTMLDivElement>){
  // A browser may coalesce the last move before release. Commit the
  // final coordinates for single-pointer edits, but do not reinterpret
  // a lifted pinch finger or apply a cancellation as a movement.
  const kind=gesture.current?.kind;
  const last=fingers.current.get(e.pointerId);
  if(last&&(kind==='resize'||kind==='pan')&&(e.clientX!==last.x||e.clientY!==last.y))move(e);
  finish(e);
 }
 function finish(e:PointerEvent<HTMLDivElement>){
  // A finger remaining after a pinch must not move the field.
  if(fingers.current.delete(e.pointerId))gesture.current=null;
 }
 return <div className="collimation-overlay" data-testid="collimation-overlay"
   role="group" aria-label="Collimation gesture area" aria-describedby="collimation-tip"
   onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={finish} onLostPointerCapture={finish}>
  <span data-collimation-gesture-surface className="collimation-gesture-surface" style={hit} aria-hidden="true"/>
  {light&&open?<div className="light-field collimation-light-field" data-testid={testId} style={box}>
   <span className="field-glints" aria-hidden="true">{stars.map(([x,y],i)=><i key={i} style={{left:x+'%',top:y+'%',animationDuration:(1.5+(i%5)*.36)+'s',animationDelay:(-i*.47)+'s'}}/>)}</span>
   <span className="field-label" hidden={field.width<100||field.height<100}>LIGHT FIELD</span></div>:open?<span className="collimation-unlit" style={box} aria-hidden="true"/>:null}
  {grips.map(g=><span key={g.id} data-collimation-grip={g.id} aria-hidden="true" className={'collimation-grip grip-'+g.id+(g.x&&g.y?' grip-diagonal':'')}
   style={{left:gripPosition(c.x,display.width/2,g.x,open),top:gripPosition(c.y,display.height/2,g.y,open)}}/>)}
  <span data-collimation-grip="centre" aria-hidden="true" className="collimation-grip grip-centre"
   style={{left:gripPosition(c.x,0,0),top:gripPosition(c.y,0,0)}}/>
 </div>;
}
