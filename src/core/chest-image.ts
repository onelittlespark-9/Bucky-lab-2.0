// Educational digital chest processing. Input is the geometry-derived line integral,
// not an image template. All filtering is restricted to the irradiated field.
export type ChestImageSettings={brightness?:number;contrast?:number;detail?:number;view?:'lateral';lateralTransfer?:'transmitted-single-scatter'};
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
 // Fixed chest display curve: preserve technique/noise changes rather than
 // stretching each field to its own histogram. Local bands boost small
 // differences while a soft shoulder limits dense mediastinal highlights.
 const fine=blur(line,mask,w,h,1),medium=blur(line,mask,w,h,4),broad=blur(line,mask,w,h,12);
 const pixels=new Uint8ClampedArray(line.length*4),contrast=clamp(settings.contrast??1,.65,1.5),detail=clamp(settings.detail??1,0,1.6),brightness=clamp(settings.brightness??0,-35,35);
 for(let i=0;i<line.length;i++){
  let gray=8;
  if(mask[i]){
   const transport=settings.view==='lateral'&&settings.lateralTransfer==='transmitted-single-scatter';
   // The denser detector range contains fewer measured photons. A limited
   // detector-domain blend reduces single-pixel noise without adding detail.
   const smooth=transport ? .54*clamp((fine[i]-2.8)/2.3,0,1)/(1+3*(fine[i]-medium[i])**2):0;
   const a=Math.max(0,line[i]*(1-smooth)+fine[i]*smooth);
   // Soft toe, higher slope through lung attenuation, gentle white shoulder.
   // Lateral anatomy overlaps more tissue along the ray. Preserve visibility
   // in its compressed middle range without stretching around individual pixels.
   const base=transport
    ? a<=1.2?8+12*a:a<=3.6?22.4+15*(a-1.2):a<=6.9?58.4+43*(a-3.6):200.3+39*(1-Math.exp(-(a-6.9)/.91))
    : settings.view==='lateral'
    ? a<=1.35?8+24*a/1.35:a<=2.65?32+(a-1.35)*92:151.6+70*(1-Math.exp(-(a-2.65)/.76))
    : a<=1.1?8+32*a/1.1:a<=3.5?40+(a-1.1)*43:143.2+62.8*(1-Math.exp(-(a-3.5)/.8));
   const midBand=fine[i]-medium[i],lowBand=medium[i]-broad[i];
   const local=clamp(midBand*42,-9,9)+clamp(lowBand*18,-8,8);
   // Do not sharpen individual quantum-noise samples or silhouette edges.
   const gate=clamp(a/.35,0,1)/(1+9*midBand*midBand+4*lowBand*lowBand);
   gray=clamp(108+(base-108)*contrast+brightness+detail*gate*local,8,245);
  }
  pixels.set([gray,gray,gray,255],i*4);
 }
 return pixels;
}
