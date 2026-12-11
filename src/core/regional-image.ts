import type {MeshRegion} from './mesh-regions';
import {processChestImage} from './chest-image';
export type RadiographRegion=MeshRegion|'Elbow';
type Profile={softFraction:number;low:number;high:number;minWindow:number;gamma:number;detail:number};
// Initial educational processing parameters, not clinically calibrated protocols.
// Each region owns its profile; the common projector retains the same pose and rays.
export const REGION_PROFILES:Record<RadiographRegion,Profile>={
 Chest:{softFraction:.8,low:.03,high:.99,minWindow:1,gamma:1,detail:.1},
 Abdomen:{softFraction:.8,low:.08,high:.98,minWindow:.65,gamma:1,detail:.12},
 Pelvis:{softFraction:.7,low:.05,high:.99,minWindow:.8,gamma:.9,detail:.16},
 Hip:{softFraction:.65,low:.04,high:.99,minWindow:.7,gamma:.9,detail:.2},
 Femur:{softFraction:.5,low:.03,high:.99,minWindow:.65,gamma:.85,detail:.2},
 Knee:{softFraction:.45,low:.03,high:.99,minWindow:.55,gamma:.85,detail:.22},
 'Tibia/fibula':{softFraction:.4,low:.02,high:.99,minWindow:.5,gamma:.82,detail:.22},
 Ankle:{softFraction:.4,low:.02,high:.99,minWindow:.45,gamma:.82,detail:.24},
 Foot:{softFraction:.35,low:.02,high:.99,minWindow:.4,gamma:.8,detail:.24},
 Shoulder:{softFraction:.6,low:.04,high:.99,minWindow:.65,gamma:.9,detail:.18},
 Humerus:{softFraction:.5,low:.03,high:.99,minWindow:.55,gamma:.85,detail:.2},
 Elbow:{softFraction:.45,low:.02,high:.99,minWindow:.45,gamma:.82,detail:.24},
 Forearm:{softFraction:.4,low:.02,high:.99,minWindow:.45,gamma:.82,detail:.23},
 Wrist:{softFraction:.35,low:.02,high:.99,minWindow:.35,gamma:.8,detail:.25},
 Hand:{softFraction:.3,low:.02,high:.99,minWindow:.3,gamma:.78,detail:.25},
 'Facial bones':{softFraction:.65,low:.04,high:.99,minWindow:.65,gamma:.9,detail:.18},
 'Cervical spine':{softFraction:.65,low:.04,high:.99,minWindow:.65,gamma:.88,detail:.2},
 'Thoracic spine':{softFraction:.75,low:.06,high:.99,minWindow:.85,gamma:.95,detail:.17},
 'Lumbar spine':{softFraction:.75,low:.06,high:.99,minWindow:.85,gamma:.92,detail:.19}
};
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
export function processRegionalImage(region:RadiographRegion,line:Float32Array,primary:Float32Array,mask:Uint8Array,w:number,h:number,expectedLine:Float32Array=line,receptorMarker?:Uint8Array){
 if(line.length!==w*h||primary.length!==line.length||mask.length!==line.length||expectedLine.length!==line.length||(receptorMarker&&receptorMarker.length!==line.length))throw Error('Invalid regional detector data');
 if(region==='Chest')return processChestImage(line,mask,w,h,{});
 const p=REGION_PROFILES[region],sample=Array.from(expectedLine).filter((v,i)=>mask[i]&&!receptorMarker?.[i]&&primary[i]>.09&&Number.isFinite(v)).sort((a,b)=>a-b);
 const lo=sample[Math.floor(sample.length*p.low)]??0,hi=sample[Math.floor(sample.length*p.high)]??1,range=Math.max(p.minWindow,hi-lo);
 const out=new Uint8ClampedArray(line.length*4);
 for(let i=0;i<line.length;i++){
  let gray=8;
  if(mask[i]){
   const a=line[i],expected=expectedLine[i],thickness=Math.max(0,primary[i]);
   // An unattenuated ray is dark, but a thin edge comes in gradually.
   // Do not draw the binary anatomy mask as an outline.
   const alpha=clamp((thickness-.01)/.19,0,1);
   const coverage=receptorMarker?.[i]?1:alpha*alpha*(3-2*alpha);
   const t=(a-lo)/range,u=Math.pow(Math.max(0,t),p.gamma);
   const base=t<0?18+16*Math.exp(3*t):u<=1?34+180*u:214+30*(1-Math.exp(-6*(u-1)));
   const x=i%w,y=Math.floor(i/w);
   let sum=0,n=0;
   if(coverage>0&&!receptorMarker?.[i])for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
    const xx=x+dx,yy=y+dy,j=yy*w+xx;
    if(xx<0||xx>=w||yy<0||yy>=h||!mask[j]||receptorMarker?.[j]||primary[j]<=.05)continue;
    // Enhance structure in the expected detector image, not individual
    // Poisson noise samples or large transitions across a bone/air boundary.
    const jump=Math.abs(expected-expectedLine[j])/range;
    const weight=(dx===0||dy===0?2:1)/(1+25*jump*jump);
    sum+=weight*expectedLine[j];n+=weight;
   }
   const structure=n?clamp((expected-sum/n)*p.detail*200/range,-7,7):0;
   gray=12+coverage*(clamp(base+structure,12,246)-12);
  }
  out.set([gray,gray,gray,255],i*4);
 }
 return out;
}
