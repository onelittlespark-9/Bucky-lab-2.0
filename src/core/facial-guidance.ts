import type {ElbowSettings} from './mesh-elbow';
import type {Field,FieldPoint} from './manual-exposure';
import {receptorPoint} from './room-surface-projection';

type Point=[number,number,number];
type GuideSource={indices:Uint32Array};
export type PosedFacialGuide={rimMidpoint:Point;coveragePoints:Float32Array};

const rim=[
 {layer:'ta2-756.l',triangle:19464,weights:[.1411709785,.771573782,.087255232],vertices:[35.9344482421875,-18.955078125,63.6138916015625,29.94537353515625,-15.4150390625,52.29949951171875,20.88165283203125,-16.3916015625,73.211669921875]},
 {layer:'ta2-756.r',triangle:19871,weights:[.6902946234,.224962488,.084742919],vertices:[-29.438018798828125,-15.048828125,51.5594482421875,-35.541534423828125,-18.955078125,63.97247314453125,-19.866943359375,-15.9033203125,73.4405517578125]},
] as const;
const whole=['ta2-756.l','ta2-756.r','ta2-818.l','ta2-818.r','ta2-748.l','ta2-748.r'];
const known=new WeakMap<Float32Array,GuideSource|null>();

/** Snap the paired approximate inferior rim landmarks to the inspected
 * source maxilla triangles. If the pack is replaced, do not reuse offsets
 * against a different head or show the generic rectangle as anatomy. */
export function posedFacialGuide(source:Float32Array,layers:Uint16Array,bones:readonly string[],positions:Float32Array):PosedFacialGuide|undefined{
 let config=known.get(source);
 if(config===undefined){
  const validated=rim.every(({layer,triangle,vertices})=>bones[layers[triangle]]===layer&&vertices.every((v,k)=>source[triangle*9+k]===v));
  if(!validated||![...whole,'ta2-520.m'].every(l=>bones.includes(l))){
   known.set(source,null);return;
  }
  const indices:number[]=[];
  // Named midface bones plus the anterior inferior frontal bone strip.
  // This is an explicit coverage proxy, not a segmented orbital volume.
  for(let i=0;i<layers.length&&layers[i]<bones.length;i++){
   const layer=bones[layers[i]],complete=whole.includes(layer);
   if(!complete&&layer!=='ta2-520.m')continue;
   for(let j=i*9;j<(i+1)*9;j+=3)if(complete||source[j+1]<=42&&source[j+2]>=40)indices.push(j);
  }
  config={indices:Uint32Array.from(indices)};known.set(source,config);
 }
 if(!config)return;
 const rimMidpoint=[0,0,0] as Point;
 for(const {triangle,weights} of rim)for(let v=0;v<3;v++)for(let k=0;k<3;k++)rimMidpoint[k]+=positions[triangle*9+v*3+k]*weights[v]/2;
 const coveragePoints=new Float32Array(config.indices.length*3);
 for(let i=0;i<config.indices.length;i++)coveragePoints.set(positions.subarray(config.indices[i],config.indices[i]+3),i*3);
 return {rimMidpoint,coveragePoints};
}

export function facialTeachingTarget(guide:PosedFacialGuide,w:number,h:number,s:ElbowSettings):{field:Field;centering:FieldPoint;basis:string}|null{
 if(!guide.coveragePoints.length)return null;
 const sid=(s.sidCm??110)*10,tubeAngleDeg=s.tubeAngleDeg??0;
 const g={sidMm:sid,sourceDistanceMm:sid,tubeAngleDeg,detectorWidthMm:w,detectorHeightMm:h,beam:'horizontal' as const,field:s.field};
 const px=(p:Point)=>{const [x,y]=receptorPoint(p,g);return {x:w/2+x,y:h/2-y};};
 let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
 for(let i=0;i<guide.coveragePoints.length;i+=3){
  const a=guide.coveragePoints,{x,y}=px([a[i],a[i+1],a[i+2]]);
  x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);
 }
 if(x1<=x0||y1<=y0)return null;
 // Deliberately don't clamp a target that misses the receptor. A clipped
 // recommendation would falsely report complete anatomical coverage.
 return {field:{x:x0-6,y:y0-6,width:x1-x0+12,height:y1-y0+12},centering:px(guide.rimMidpoint),
  basis:'Coverage guide: projected maxillae, zygomatic and nasal bones, and the lower frontal bone strip, plus 6 mm. Cross: approximate lower orbital rim midpoint on this model.'};
}
