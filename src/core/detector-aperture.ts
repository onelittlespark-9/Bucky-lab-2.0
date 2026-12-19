/** Convert a field in detector mm into half-open sample bounds on the 1 mm grid.
 * Acquisition rays hit the centres (i + 0.5), not the pixel corners. */
export function detectorSampleBounds(field:{x:number;y:number;width:number;height:number},width:number,height:number){
 // A mm → percent → mm conversion can move an exact half-mm edge by a
 // few ulps. Keep the left/top-inclusive convention stable on those ties.
 const index=(edge:number,limit:number)=>Math.max(0,Math.min(limit,Math.ceil(edge-.5-1e-12)));
 const x0=index(field.x,width),y0=index(field.y,height);
 return {
  x0,y0,
  x1:field.width>0?Math.max(x0,index(field.x+field.width,width)):x0,
  y1:field.height>0?Math.max(y0,index(field.y+field.height,height)):y0,
 };
}

type DetectorRect={x:number;y:number;width:number;height:number};
export function sampledProjectionCoverage(end:DetectorRect,field:DetectorRect,w:number,h:number){
 if(end.x<0||end.y<0||end.x+end.width>w||end.y+end.height>h)return 'off-receptor';
 const a=detectorSampleBounds(field,w,h);
 if(a.x1<=a.x0||a.y1<=a.y0||end.x+end.width<=a.x0||end.y+end.height<=a.y0||end.x>=a.x1||end.y>=a.y1)return 'outside-field';
 return end.x>=a.x0&&end.y>=a.y0&&end.x+end.width<=a.x1&&end.y+end.height<=a.y1?'fits':'clipped';
}
