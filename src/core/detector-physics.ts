import {MARKER_TRANSMISSION} from './receptor-marker';
import {isRigidLateralSpine} from './rigid-spine-route';
// Educational detector model, not calibrated dosimetry. Counts are arbitrary.
export type DetectorOptions={grid:boolean;seed:number;incidentCounts:number;scatterStrength?:number;readNoise?:number;quantumNoise?:boolean;fullWellCounts?:number;scatterModel?:'transmitted-single-scatter'};
/** Use transmitted scatter only for sources with a measured image gate.
 * The legacy broad source is otherwise retained for unrelated projections. */
export function regionalScatterModel(region:string,projection='',sourceKind?:string):DetectorOptions['scatterModel']{
 const registeredFrontal=region==='Chest'&&sourceKind==='radregistry-credited-candidate'&&/^(AP|PA)\b/i.test(projection);
 const registeredSupineAbdomen=region==='Abdomen'&&projection==='AP supine'&&sourceKind==='registered-regional-density';
 const atlasApHip=region==='Hip'&&projection==='AP'&&(sourceKind===undefined||sourceKind==='atlas');
 const supportedLateralSpine=sourceKind==='registered-regional-density'&&(isRigidLateralSpine(region,projection)||(region==='Cervical spine'&&projection==='Lateral erect'));
 // In these two ankle views the long overlapping foot path made the
 // legacy scatter source almost constant through the distal joint.
 const frontalAnkle=region==='Ankle'&&/^(AP|Mortise)$/i.test(projection);
 // Preserve dense-path contrast in the validated lateral foot projection.
 const atlasLateralFoot=region==='Foot'&&projection==='Lateral'&&(sourceKind===undefined||sourceKind==='atlas');
 return atlasLateralFoot||region==='Facial bones'||registeredFrontal||registeredSupineAbdomen||supportedLateralSpine||frontalAnkle||atlasApHip?'transmitted-single-scatter':undefined;
}
export const detectorPrimaryTransmission=(grid:boolean)=>grid?.72:1;
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
function rng(seed:number){let x=(seed|0)||1;return ()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return ((x>>>0)+.5)/4294967296;};}
function normal(r:()=>number){return Math.sqrt(-2*Math.log(r()))*Math.cos(2*Math.PI*r());}
function poisson(lambda:number,r:()=>number){
 if(lambda<=0)return 0;
 if(lambda>=32)return Math.max(0,Math.round(lambda+Math.sqrt(lambda)*normal(r)));
 const limit=Math.exp(-lambda);let p=1,k=0;do{p*=r();k++;}while(p>limit);return k-1;
}
export function simulateDetector(line:Float32Array,mask:Uint8Array,w:number,h:number,o:DetectorOptions,receptorMarker?:Uint8Array){
 if(line.length!==w*h||mask.length!==line.length||(receptorMarker&&receptorMarker.length!==line.length)||!Number.isFinite(o.incidentCounts)||o.incidentCounts<=0)throw Error('Invalid detector input');
 const n=w*h,stride=w+1,sum=new Float64Array((w+1)*(h+1)),fieldCount=mask.reduce((a,b)=>a+(b?1:0),0);
 for(let y=0;y<h;y++){let row=0;for(let x=0;x<w;x++){const i=y*w+x,j=(y+1)*stride+x+1;if(mask[i]){
  const tau=Math.max(0,line[i]);
  // Single-scatter teaching approximation: interaction at depth u followed
  // by attenuation on the remaining path. Integrating exp(-u)*exp(-(tau-u))
  // over 0..tau gives tau*exp(-tau). The blur approximates angular spread.
  // No claim of a calibrated scatter field; legacy routing stays the default.
  row+=o.scatterModel==='transmitted-single-scatter'?tau*Math.exp(-tau):1-Math.exp(-tau);
 }sum[j]=sum[j-stride]+row;}}
 const primary=new Float32Array(n),scatter=new Float32Array(n),measured=new Float32Array(n),displayLine=new Float32Array(n),expectedLine=new Float32Array(n);
 const random=rng(o.seed),radius=Math.max(4,Math.round(Math.min(w,h)*.09));
 const pt=detectorPrimaryTransmission(o.grid),st=o.grid?.18:1,strength=clamp(o.scatterStrength??.16,0,.5)*Math.sqrt(fieldCount/n);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=y*w+x;if(!mask[i])continue;
  const a=Math.max(0,x-radius),b=Math.min(w,x+radius+1),c=Math.max(0,y-radius),d=Math.min(h,y+radius+1);
  // At the receptor boundary, outside-array pixels are unknown, not air.
  // Normalize by the sensor footprint. In-detector collimation still counts
  // unirradiated pixels as zero, so opening the actual field increases scatter.
  const broad=(sum[d*stride+b]-sum[c*stride+b]-sum[d*stride+a]+sum[c*stride+a])/((b-a)*(d-c));
  // A flat absorber immediately above the receptor blocks both incoming
  // components locally. Do not add the marker to the patient's scatter source.
  const transmission=receptorMarker?.[i]?MARKER_TRANSMISSION:1;
  primary[i]=o.incidentCounts*pt*Math.exp(-Math.max(0,line[i]))*transmission;
  scatter[i]=o.incidentCounts*st*strength*broad*transmission;
  const expected=primary[i]+scatter[i],fullWell=o.fullWellCounts??250000;
  measured[i]=Math.min(fullWell,Math.max(.01,o.quantumNoise===false?expected:poisson(expected,random)+Math.max(0,o.readNoise??1.5)*normal(random)));
  displayLine[i]=Math.max(0,-Math.log(clamp(measured[i]/(o.incidentCounts*pt),1e-6,1)));
  expectedLine[i]=Math.max(0,-Math.log(clamp(Math.min(fullWell,expected)/(o.incidentCounts*pt),1e-6,1)));
 }
 return {primary,scatter,measured,displayLine,expectedLine};
}
