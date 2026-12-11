/** Positions refer to the receptor as seen from the tube, not patient laterality. */
export const RECEPTOR_MARKER_PLACES=['upper-left','upper-right','lower-left','lower-right'] as const;
export const INBOARD_RECEPTOR_MARKER_PLACES=['upper-left-inboard','upper-right-inboard'] as const;
export type ReceptorMarkerPlace=typeof RECEPTOR_MARKER_PLACES[number]|typeof INBOARD_RECEPTOR_MARKER_PLACES[number];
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
// Left is fixed by the current registered elbow. No right-side anatomy is
// generated. The radiopaque glyph lies directly in the receptor plane.
export function receptorMarkerStrokes(place:ReceptorMarkerPlace,w:number,h:number){
 const {x,y}=receptorMarkerOrigin(place,w,h);
 return [{x,y,width:MARKER_STROKE,height:MARKER_HEIGHT},
         {x:x+MARKER_STROKE,y:y+MARKER_HEIGHT-MARKER_STROKE,width:MARKER_WIDTH-MARKER_STROKE,height:MARKER_STROKE}];
}
export function exposedReceptorMarker(place:ReceptorMarkerPlace,w:number,h:number,field:Uint8Array){
 const mask=new Uint8Array(w*h);
 let samples=0;
 for(const p of receptorMarkerStrokes(place,w,h)){
  for(let y=Math.max(0,p.y);y<Math.min(h,p.y+p.height);y++)for(let x=Math.max(0,p.x);x<Math.min(w,p.x+p.width);x++){
   const i=y*w+x;if(field[i]){mask[i]=1;samples++;}
  }
 }
 return samples?{mask,samples}:null;
}
