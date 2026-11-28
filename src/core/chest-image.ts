// Educational digital chest processing. Input is the geometry-derived line integral,
// not an image template. All filtering is restricted to the irradiated field.
export type ChestImageSettings={brightness?:number;contrast?:number;detail?:number};
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
function blur(input:Float32Array,mask:Uint8Array,w:number,h:number,r:number){
 const sum=new Float64Array((w+1)*(h+1)),count=new Uint32Array(sum.length),stride=w+1;
 for(let y=0;y<h;y++){let row=0,n=0;for(let x=0;x<w;x++){const i=y*w+x;if(mask[i]){row+=input[i];n++}const j=(y+1)*stride+x+1;sum[j]=sum[j-stride]+row;count[j]=count[j-stride]+n;}}
 const out=new Float32Array(input.length);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;if(!mask[i])continue;const a=Math.max(0,x-r),b=Math.min(w,x+r+1),c=Math.max(0,y-r),d=Math.min(h,y+r+1),A=c*stride+a,B=c*stride+b,C=d*stride+a,D=d*stride+b;out[i]=(sum[D]-sum[B]-sum[C]+sum[A])/Math.max(1,count[D]-count[B]-count[C]+count[A]);}
 return out;
}
export function processChestImage(line:Float32Array,mask:Uint8Array,w:number,h:number,settings:ChestImageSettings={}){
 if(line.length!==w*h||mask.length!==line.length)throw Error('Invalid chest detector data');
 // Fixed soft-tissue-equivalent response, preserving density differences across exposures.
 // Compress broad attenuation differences, retain low-amplitude local structures.
 const fine=blur(line,mask,w,h,1),medium=blur(line,mask,w,h,5),broad=blur(line,mask,w,h,18);
 const pixels=new Uint8ClampedArray(line.length*4),contrast=clamp(settings.contrast??1,.65,1.5),detail=clamp(settings.detail??1,0,1.6),brightness=clamp(settings.brightness??0,-35,35);
 for(let i=0;i<line.length;i++){
  let gray=8;
  if(mask[i]){
   const a=Math.max(0,line[i]),raw=8+232*(1-Math.exp(-a/2.8));
   // Expand the diagnostically useful mid-range; compress the bright shoulder.
   const base=raw<100?8+(raw-8)*.82:raw<200?83.44+(raw-100)*1.28:211.44+(raw-200)*.71;
   const local=clamp((fine[i]-medium[i])*28,-12,12)+clamp((medium[i]-broad[i])*14,-10,10);
   const high=clamp((a-fine[i])*12,-6,6);
   // Limit enhancement at strong boundaries; never invent vascular texture.
   const gate=clamp(a/.24,0,1)/(1+Math.abs(a-broad[i])*.7);
   gray=clamp(108+(base-108)*contrast+brightness+detail*gate*(local+high),8,245);
  }
  pixels.set([gray,gray,gray,255],i*4);
 }
 return pixels;
}
