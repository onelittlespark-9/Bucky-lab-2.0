/** Positions refer to the receptor as seen from the tube, not patient laterality. */
export const RECEPTOR_MARKER_PLACES=['upper-left','upper-right','lower-left','lower-right'] as const;
export const INBOARD_RECEPTOR_MARKER_PLACES=['upper-left-inboard','upper-right-inboard'] as const;
export type ReceptorMarkerPlace=typeof RECEPTOR_MARKER_PLACES[number]|typeof INBOARD_RECEPTOR_MARKER_PLACES[number];
export type ReceptorMarkerLetter='L'|'R';
export const MARKER_TRANSMISSION=.006;
export const MARKER_STROKE=3;
export const MARKER_WIDTH=11;
export const MARKER_HEIGHT=16;
export function receptorMarkerOrigin(place:ReceptorMarkerPlace,w:number,h:number){
 // The additional placements are fixed in receptor coordinates. They do
 // not follow the field or centre on the anatomy automatically.
 const inboard=place.endsWith('-inboard'),left=place.includes('-left');
 const x=inboard?(left?.23:.77):(left?.17:.83);
 const y=inboard?.22:place.startsWith('upper')?.16:.84;
 return {x:Math.round(w*x-MARKER_WIDTH/2),y:Math.round(h*y-MARKER_HEIGHT/2)};
}
// The glyph lies directly in the receptor plane. Existing elbow callers
// retain exactly the original L; bilateral hip allows independent choice.
export function receptorMarkerStrokes(place:ReceptorMarkerPlace,w:number,h:number,letter:ReceptorMarkerLetter='L'){
 const {x,y}=receptorMarkerOrigin(place,w,h);
 if(letter==='R'){
  const rows=['11110','11011','11011','11110','11100','11010','11001','11001'];
  return rows.flatMap((row,j)=>[...row].flatMap((cell,i)=>cell==='1'?[{x:x+i*2,y:y+j*2,width:2,height:2}]:[]));
 }
 return [{x,y,width:MARKER_STROKE,height:MARKER_HEIGHT},
         {x:x+MARKER_STROKE,y:y+MARKER_HEIGHT-MARKER_STROKE,width:MARKER_WIDTH-MARKER_STROKE,height:MARKER_STROKE}];
}
export function exposedReceptorMarker(place:ReceptorMarkerPlace,w:number,h:number,field:Uint8Array,letter:ReceptorMarkerLetter='L'){
 const mask=new Uint8Array(w*h);
 let samples=0;
 for(const p of receptorMarkerStrokes(place,w,h,letter)){
  for(let y=Math.max(0,p.y);y<Math.min(h,p.y+p.height);y++)for(let x=Math.max(0,p.x);x<Math.min(w,p.x+p.width);x++){
   const i=y*w+x;if(field[i]){mask[i]=1;samples++;}
  }
 }
 return samples?{mask,samples}:null;
}
