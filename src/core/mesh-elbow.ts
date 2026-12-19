import {exposedReceptorMarker,MARKER_TRANSMISSION,type ReceptorMarkerPlace,type ReceptorMarkerLetter} from './receptor-marker';
import {detectorSampleBounds} from './detector-aperture';
import type {FacialContact} from './facial-contact';
import type {PosedFacialGuide} from './facial-guidance';
import {type RegionalMaterial,type MaterialLengths} from './regional-materials';
import {processRegionalImage,REGION_PROFILES,type RadiographRegion} from './regional-image';
import {airwayMaterialPaths,occupiedPath,orientedMaterialIntervals,pairedMaterialPath,type DepthInterval} from './projection-material-path';
import {projectAbdomenDensity,type AbdomenPose} from './abdomen-density';
import {chestRay,chestSpectrum,relativeDetectorFluence,regionalRay} from './chest-physics';
import {simulateDetector,type DetectorOptions} from './detector-physics';
import {processChestImage} from './chest-image';
import {buildSoftTissueEnvelope} from './soft-tissue-envelope';
import * as THREE from 'three';
type Point=[number,number,number];
export type BoneTriangle={bone:number;points:[Point,Point,Point];tissue?:'muscle'};
export type ElbowModel={triangles:BoneTriangle[];medial:Point;lateral:Point};
const asset='/anatomy/regional/elbow-left.bin';
export function decodePackedElbow(buffer:ArrayBuffer):ElbowModel{
 const v=new DataView(buffer);
 if(buffer.byteLength<36||v.getUint32(0,true)!==0x314c4542)throw Error('Elbow anatomy file is missing or invalid');
 const count=v.getUint32(4,true);
 if(!count||count>1000000||buffer.byteLength!==32+count*40)throw Error('Elbow anatomy file has an invalid length');
 const point=(offset:number):Point=>[v.getFloat32(offset,true),v.getFloat32(offset+4,true),v.getFloat32(offset+8,true)];
 const medial=point(8),lateral=point(20),triangles:BoneTriangle[]=[];
 if(![...medial,...lateral].every(Number.isFinite))throw Error('Invalid elbow landmarks');
 for(let i=0;i<count;i++){const o=32+i*40,bone=v.getUint16(o,true),tissue=v.getUint16(o+2,true),points:[Point,Point,Point]=[point(o+4),point(o+16),point(o+28)];
 if(bone>29||tissue>1||!points.flat().every(Number.isFinite))throw Error('Invalid regional anatomy triangle');
 triangles.push({bone,points,...(tissue?{tissue:'muscle' as const}:{})});}
 if(new Set(triangles.map(t=>t.bone)).size!==30)throw Error('Elbow anatomical structures are incomplete');
 return {triangles,medial,lateral};
}
export async function loadElbowMesh():Promise<ElbowModel>{
 const response=await fetch(asset,{cache:'no-cache',signal:AbortSignal.timeout(30000)});
 if(!response.ok||response.headers.get('content-type')?.includes('text/html'))throw Error('Regional elbow anatomy asset is unavailable on this deployment ('+response.status+')');
 return decodePackedElbow(await response.arrayBuffer());
}
export function hingePoint(p:Point,medial:Point,lateral:Point,flexion:number):Point{
 const a=new THREE.Vector3(...medial),b=new THREE.Vector3(...lateral),pivot=a.clone().add(b).multiplyScalar(.5),axis=b.sub(a).normalize();
 return new THREE.Vector3(...p).sub(pivot).applyAxisAngle(axis,-flexion*Math.PI/180).add(pivot).toArray() as Point;
}
export type ElbowField={x:number;y:number;width:number;height:number};
export type ElbowSettings={flexion:number;view:'AP'|'Lateral';rotation:number;patientX:number;patientY:number;field:ElbowField;kVp:number;mAs:number;tubeAngleDeg?:number;sidCm?:number;showMuscles?:boolean;receptorMarker?:ReceptorMarkerPlace;receptorMarkerLetter?:ReceptorMarkerLetter;detector?:{grid:boolean;seed:number;scatterStrength?:number;quantumNoise?:boolean;scatterModel?:DetectorOptions['scatterModel']}};
export const ELBOW_PIXELS={width:300,height:240};
export const ELBOW_RECEPTOR_OFFSET_MM=100;
export function elbowPhysicalPoint(model:ElbowModel,settings:ElbowSettings,p:Point,bone:number,muscle=false):Point{
 const pivot=new THREE.Vector3(...model.medial).add(new THREE.Vector3(...model.lateral)).multiplyScalar(.5);
 const weight=muscle?Math.max(0,Math.min(1,(pivot.y+.055-p[1])/.11)):bone?1:0;
 // Approximate smooth joint deformation, not a biomechanical muscle simulation.
 const blend=weight*weight*(3-2*weight);
 const v=new THREE.Vector3(...(blend?hingePoint(p,model.medial,model.lateral,settings.flexion*blend):p)).sub(pivot);
 const angle=(settings.rotation+(settings.view==='Lateral'?90:0))*Math.PI/180,cs=Math.cos(angle),sn=Math.sin(angle);
 return [v.y*1000+settings.patientX,-(v.x*cs-v.z*sn)*1000-settings.patientY,(v.x*sn+v.z*cs)*1000+ELBOW_RECEPTOR_OFFSET_MM];
}
export interface PosedElbow {shoulderJoint?:Point;facialGuide?:PosedFacialGuide;facialContact?:FacialContact;densityRoomSkin?:Float32Array;densityPositioningSkin?:Float32Array;densityRoomContext?:Float32Array;abdomenPose?:AbdomenPose;regionalMaterials?:readonly RegionalMaterial[];intervalLayers?:readonly boolean[];radiographRegion?:RadiographRegion;positions:Float32Array;colours:Float32Array;layers:Uint16Array;boneOnly?:boolean;boneCount?:number;forearmBoneNames?:readonly string[];footBoneNames?:readonly string[];materialWeights?:readonly number[];chestProcessing?:boolean;chestView?:'lateral';chestAirwayDepth?:boolean;chordLayers?:readonly boolean[];lungChordLayers?:readonly number[];heartChordLayer?:number;chestLayerNames?:readonly string[];regionalEnvelopeLayer?:number;regionalBackgroundSoftFraction?:number;connectiveLayers?:readonly number[]}
export function poseElbow(model:ElbowModel,settings:ElbowSettings):PosedElbow{
 const tris=model.triangles.filter(t=>!t.tissue||settings.showMuscles!==false);
 const positions=new Float32Array(tris.length*9),colours=new Float32Array(positions.length),layers=new Uint16Array(tris.length);
 let i=0;for(const t of tris){layers[i/9]=t.bone;for(const p of t.points){positions.set(elbowPhysicalPoint(model,settings,p,t.bone,t.tissue==='muscle'),i);colours.set(t.tissue==='muscle'?[.72,.38,.30]:[.92,.83,.66],i);i+=3;}}
 return {positions,colours,layers};
}
// A solid cardiac volume replaces lung, rather than contributing both tissue types.
// Inputs are detector-ray entry/exit distances in mm. Disjoint and missing
// intersections have zero overlap. The same posed geometry supplies all chords.
export function chordOverlap(a0:number,a1:number,b0:number,b1:number){
 return Math.max(0,Math.min(a1,b1)-Math.max(a0,b0));
}
export function projectElbow(model:ElbowModel,settings:ElbowSettings,posed=poseElbow(model,settings),detector=ELBOW_PIXELS){
 const {width:w,height:h}=detector,n=w*h;
 if(posed.abdomenPose)return projectAbdomenDensity(posed.abdomenPose,settings,w,h);
 const {x0,y0,x1,y1}=detectorSampleBounds(settings.field,w,h);
 const layerCount=Math.max(3,...new Set(Array.from(posed.layers,n=>n+1))),boneCount=posed.boneOnly?layerCount:posed.boneCount??3;
 const layers=Array.from({length:layerCount},()=>new Float32Array(n));
 // Atlas torso surfaces can have inconsistent winding. For the skin and solid
 // organ envelopes use the entry/exit chord, independent of triangle orientation.
 const chords=Array.from({length:layerCount},(_,i)=>posed.chordLayers?.[i]?{entry:new Float32Array(n).fill(Infinity),exit:new Float32Array(n).fill(-Infinity)}:null);
 // Concave/disconnected abdominal organs need separate material intervals, not a single outer chord.
 const intervalHits=Array.from({length:layerCount},(_,i)=>posed.intervalLayers?.[i]?new Map<number,number[]>():null);
 const chestNames=posed.chestLayerNames,regionalLayer=posed.regionalEnvelopeLayer,spectrum=chestNames||regionalLayer!==undefined?chestSpectrum(settings.kVp):null;
 const skinLayer=chestNames?.indexOf('skin')??-1,vesselLayers=chestNames?.flatMap((name,i)=>/^(pulmonary_vessels|pulmonary_segmental_arteries|pulmonary_segmental_veins|synthetic_pulmonary_vessels)$/.test(name)?[i]:[])??[],airwayLayers=chestNames?.flatMap((name,i)=>/^(trachea|bronchi)$/.test(name)?[i]:[])??[];
 const heartChord=posed.heartChordLayer===undefined?null:chords[posed.heartChordLayer];
 const heartWeight=posed.heartChordLayer===undefined?0:posed.materialWeights?.[posed.heartChordLayer]??0;
 const lungChordLayers=posed.lungChordLayers??[];
 const axialBoneLayers=chestNames?.flatMap((n,i)=>i<boneCount&&/spine|vertebra/.test(n)?[i]:[])??[];
 const organHits=chestNames?Array.from({length:layerCount},(_,l)=>lungChordLayers.includes(l)||l===posed.heartChordLayer||posed.chestAirwayDepth&&airwayLayers.includes(l)?new Map<number,number[]>():null):[];
 const organIntervals=(l:number,i:number):DepthInterval[]=>{
  const hits=organHits[l]?.get(i),ch=chords[l];
  if(!ch||ch.exit[i]<=ch.entry[i])return [];
  const intervals=hits?orientedMaterialIntervals(hits):null;
  // Keep the existing measured envelope for source patches with open winding.
  return intervals?.length?intervals:[[ch.entry[i],ch.exit[i]]];
 };

 const depth=new Float32Array(n).fill(-Infinity),shading=new Float32Array(n),isMuscle=new Uint8Array(n);
 const angleTan=Math.tan((settings.tubeAngleDeg??0)*Math.PI/180),sid=settings.sidCm?Math.max(700,settings.sidCm*10):null;
 function screen(i:number):Point{
  const [x,y,z]=posed.positions.subarray(i,i+3);
  const m=sid?sid/Math.max(1,sid-z):1;
  return [w/2+x*m,h/2-(y+z*angleTan)*m,z];
 }
 for(let i=0;i<posed.layers.length;i++){
  const bone=posed.layers[i],offset=i*9;
  const a=screen(offset),b=screen(offset+3),c=screen(offset+6);
  const det=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);if(Math.abs(det)<1e-8)continue;
  const xmin=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),xmax=Math.min(w-1,Math.ceil(Math.max(a[0],b[0],c[0]))),
        ymin=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),ymax=Math.min(h-1,Math.ceil(Math.max(a[1],b[1],c[1])));
  const normal=new THREE.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).cross(new THREE.Vector3(c[0]-a[0],c[1]-a[1],c[2]-a[2])).normalize();
  const light=.45+.55*Math.abs(normal.dot(new THREE.Vector3(.25,-.4,.88).normalize()));
  for(let y=ymin;y<=ymax;y++)for(let x=xmin;x<=xmax;x++){
   const u=((x+.5-a[0])*(c[1]-a[1])-(y+.5-a[1])*(c[0]-a[0]))/det;
   const v=((b[0]-a[0])*(y+.5-a[1])-(b[1]-a[1])*(x+.5-a[0]))/det;
   if(u<0||v<0||u+v>1)continue;
   const z=sid?sid-1/((1-u-v)/(sid-a[2])+u/(sid-b[2])+v/(sid-c[2])):a[2]+u*(b[2]-a[2])+v*(c[2]-a[2]),i=y*w+x;
   layers[bone][i]+=Math.sign(det)*z;
   const hits=intervalHits[bone],inField=x>=x0&&x<x1&&y>=y0&&y<y1;
   if(hits&&inField){const previous=hits.get(i);if(previous)previous.push(z);else hits.set(i,[z]);}
   const organ=organHits[bone];
   if(organ&&inField){const previous=organ.get(i);if(previous)previous.push(z,Math.sign(det));else organ.set(i,[z,Math.sign(det)]);}
   const chord=chords[bone];if(chord){chord.entry[i]=Math.min(chord.entry[i],z);chord.exit[i]=Math.max(chord.exit[i],z);}
   if(z>depth[i]){depth[i]=z;shading[i]=light;isMuscle[i]=bone>=boneCount?1:0;}
  }
 }
 const connective=new Set(posed.connectiveLayers??[]);
 const surface=new Uint8ClampedArray(n*4),radiograph=new Uint8ClampedArray(n*4),lineIntegral=new Float32Array(n),fieldMask=new Uint8Array(n),detectorSignal=new Float32Array(n);
 for(let i=0;i<n;i++){
  if(Number.isFinite(depth[i]))surface.set((isMuscle[i]?[194,105,93]:[242,226,194]).map(c=>c*shading[i]).concat(255),i*4);
  const x=i%w,y=Math.floor(i/w),inside=x>=x0&&x<x1&&y>=y0&&y<y1;
  let weighted=layers.reduce((sum,layer,index)=>sum+(chords[index]?Math.max(0,chords[index]!.exit[i]-chords[index]!.entry[i]):Math.abs(layer[i]))*(posed.materialWeights?.[index]??(index<boneCount?1:.22)),0);
  // Remove the negative lung substitution from the part of the ray occupied by
  // the heart. Keep organ-isolation renders and legacy non-chest paths unchanged.
  if(heartChord&&heartWeight>0&&heartChord.exit[i]>heartChord.entry[i]){
   for(const l of lungChordLayers){const lung=chords[l],weight=posed.materialWeights?.[l]??0;
    if(lung&&weight<0)weighted-=weight*chordOverlap(lung.entry[i],lung.exit[i],heartChord.entry[i],heartChord.exit[i]);
   }
  }
  const mm=weighted*(sid?Math.hypot(1,(x+.5-w/2)/sid,(h/2-y-.5)/sid+angleTan):1/Math.cos((settings.tubeAngleDeg??0)*Math.PI/180));
  const mu=.038*Math.pow(60/settings.kVp,1.3),signal=1-Math.exp(-Math.max(0,mm)*mu);
  if(inside){fieldMask[i]=1;lineIntegral[i]=Math.max(0,mm)*mu; }
  if(inside&&spectrum&&skinLayer>=0){
   const enabled=(l:number)=>posed.materialWeights?.[l]!==0;
   const skin=chords[skinLayer],envelope=skin&&enabled(skinLayer)?Math.max(0,skin.exit[i]-skin.entry[i]):0;
   const heartLayer=posed.heartChordLayer;
   const heart=heartLayer!==undefined&&enabled(heartLayer)?organIntervals(heartLayer,i):[];
   const lungs:DepthInterval[]=[];
   for(const l of lungChordLayers)if(enabled(l))lungs.push(...organIntervals(l,i));
   const lung=envelope&&skin?occupiedPath(lungs,heart,skin.entry[i],skin.exit[i]):0;
   const length=(l:number)=>enabled(l)?Math.abs(layers[l][i]):0;
   let bone=0;for(let l=0;l<boneCount;l++)bone+=length(l);
   // Retain a compact shell contribution on wide vertebral chords without
   // treating the whole vertebral body as solid, uniformly dense bone.
   const trabecular=axialBoneLayers.reduce((sum,l)=>sum+Math.max(0,length(l)-4),0);
   const vessel=vesselLayers.reduce((sum,l)=>sum+length(l),0);
   let airway=airwayLayers.reduce((sum,l)=>sum+length(l),0),airwayInLung:number|undefined;
   if(posed.chestAirwayDepth&&skin&&envelope&&airway>0){
    const air:DepthInterval[]=[];
    let closed=true;
    for(const l of airwayLayers){
     if(!enabled(l))continue;
     const hits=organHits[l]?.get(i);
     if(!hits)continue;
     const spans=orientedMaterialIntervals(hits);
     if(!spans){closed=false;break;}
     air.push(...spans);
    }
    // If a source ray has a non-closing surface, keep its previous budget.
    if(closed&&air.length){
     const paths=airwayMaterialPaths(air,lungs,heart,skin.entry[i],skin.exit[i]);
     airway=paths.total;
     airwayInLung=paths.inLung;
    }
   }
   const obliquity=sid?Math.hypot(1,(x+.5-w/2)/sid,(h/2-y-.5)/sid+angleTan):1/Math.cos((settings.tubeAngleDeg??0)*Math.PI/180);
   const fatLayer=chestNames?.indexOf('ct_hu_fat')??-1,fat=fatLayer>=0?length(fatLayer):0;
   const intermediateLayer=chestNames?.indexOf('ct_lung_intermediate')??-1,denseLayer=chestNames?.indexOf('ct_lung_dense')??-1;
   lineIntegral[i]=chestRay({envelope,lung,bone,trabecular,vessel,airway,airwayInLung,fat,lungIntermediate:intermediateLayer>=0?length(intermediateLayer):0,lungDense:denseLayer>=0?length(denseLayer):0},spectrum,obliquity);
  }
  if(inside)detectorSignal[i]=relativeDetectorFluence(lineIntegral[i],settings.mAs,settings.sidCm??180);
  if(inside&&spectrum&&regionalLayer!==undefined){
   const envelopeChord=chords[regionalLayer],envelope=posed.materialWeights?.[regionalLayer]===0?0:envelopeChord?Math.max(0,envelopeChord.exit[i]-envelopeChord.entry[i]):Math.abs(layers[regionalLayer][i]);let bone=0,muscle=0,cortex=0;const materialLengths:MaterialLengths={};
   for(let l=0;l<layerCount;l++){if(l===regionalLayer||posed.materialWeights?.[l]===0)continue;const ch=chords[l],hits=intervalHits[l],length=hits?pairedMaterialPath(hits.get(i)??[],envelopeChord?.entry[i]??Infinity,envelopeChord?.exit[i]??-Infinity):ch?Math.max(0,ch.exit[i]-ch.entry[i]):Math.abs(layers[l][i]);const material=posed.regionalMaterials?.[l]??(l<boneCount?'bone':connective.has(l)?'connective':'muscle');materialLengths[material]=(materialLengths[material]??0)+length;if(l<boneCount){bone+=length;cortex+=Math.min(length,3);}else muscle+=length*(connective.has(l)?1.08:1);}
   const obliquity=sid?Math.hypot(1,(x+.5-w/2)/sid,(h/2-y-.5)/sid+angleTan):1/Math.cos((settings.tubeAngleDeg??0)*Math.PI/180);
   lineIntegral[i]=regionalRay(envelope,bone,muscle,cortex,spectrum,obliquity,posed.radiographRegion?REGION_PROFILES[posed.radiographRegion].softFraction:posed.regionalBackgroundSoftFraction,materialLengths);detectorSignal[i]=relativeDetectorFluence(lineIntegral[i],settings.mAs,settings.sidCm??180);
  }
  const gray=inside?regionalLayer!==undefined?8+232*lineIntegral[i]/(lineIntegral[i]+2.2):Math.max(8,Math.min(245,14+225*signal-6*Math.log(Math.max(.1,settings.mAs/3)))):8;
  radiograph.set([gray,gray,gray,255],i*4);
 }
 const letter=posed.radiographRegion==='Elbow'?'L':posed.radiographRegion==='Hip'?settings.receptorMarkerLetter:undefined;
 const marker=letter&&settings.receptorMarker?exposedReceptorMarker(settings.receptorMarker,w,h,fieldMask,letter):null;
 const response=settings.detector?simulateDetector(lineIntegral,fieldMask,w,h,{...settings.detector,incidentCounts:Math.max(1,14000*settings.mAs/3*Math.pow(180/(settings.sidCm??180),2)*Math.pow(settings.kVp/100,1.5))},marker?.mask):null;
 const displayLine=response?.displayLine??(marker?lineIntegral.map((tau,i)=>tau-(marker.mask[i]?Math.log(MARKER_TRANSMISSION):0)):lineIntegral);
 if(response&&!posed.chestProcessing)for(let i=0;i<n;i++){const gray=fieldMask[i]?8+232*displayLine[i]/(displayLine[i]+2.2):8;radiograph.set([gray,gray,gray,255],i*4);}
 return {width:w,height:h,surface,radiograph:posed.chestProcessing?processChestImage(displayLine,fieldMask,w,h,{view:posed.chestView,lateralTransfer:settings.detector?.scatterModel}):posed.radiographRegion?processRegionalImage(posed.radiographRegion,displayLine,lineIntegral,fieldMask,w,h,response?.expectedLine??lineIntegral,marker?.mask):radiograph,lineIntegral,displayLine,fieldMask,detectorSignal,detectorResponse:response,markerSamples:marker?.samples??0};
}

const elbowEnvelopeCache=new WeakMap<ElbowModel,ElbowModel>();
/** Fit the envelope once in neutral coordinates, then articulate the same surface. */
export function poseElbowWithEnvelope(model:ElbowModel,settings:ElbowSettings):PosedElbow{
 let full=elbowEnvelopeCache.get(model);
 if(!full){
  const neutral=poseElbow(model,{...settings,view:'AP',rotation:0,patientX:0,patientY:0,flexion:0,showMuscles:true});
  const skin=buildSoftTissueEnvelope(neutral.positions,neutral.layers,5),pivot=model.medial.map((v,i)=>(v+model.lateral[i])/2);
  const triangles=model.triangles.slice(),layer=Math.max(...new Set(model.triangles.map(t=>t.bone)))+1;
  for(let i=0;i<skin.length;i+=9){
   const point=(j:number):Point=>[pivot[0]-skin[j+1]/1000,pivot[1]+skin[j]/1000,pivot[2]+(skin[j+2]-ELBOW_RECEPTOR_OFFSET_MM)/1000];
   triangles.push({bone:layer,tissue:'muscle',points:[point(i),point(i+3),point(i+6)]});
  }
  full={...model,triangles};elbowEnvelopeCache.set(model,full);
 }
 const posed=poseElbow(full,{...settings,showMuscles:true}),layer=full.triangles[full.triangles.length-1].bone;
 for(let i=0;i<posed.layers.length;i++)if(posed.layers[i]===layer)for(let j=0;j<9;j+=3)posed.colours.set([.85,.66,.53],i*9+j);
 return {...posed,radiographRegion:'Elbow',regionalEnvelopeLayer:layer,boneCount:3};
}

// Skin opacity is display-only; never filter the acquisition buffer.
export function elbowEnvelopeDisplay(pose:PosedElbow,opacity:number,bonesOnly=false){
 const positions:number[]=[],colours:number[]=[],skinPositions:number[]=[],skinColours:number[]=[];
 for(let i=0;i<pose.layers.length;i++){
  const skin=pose.layers[i]===pose.regionalEnvelopeLayer,o=i*9;
  if(!skin&&bonesOnly&&pose.layers[i]>=(pose.boneCount??3))continue;
  (skin?skinPositions:positions).push(...pose.positions.subarray(o,o+9));
  (skin?skinColours:colours).push(...pose.colours.subarray(o,o+9));
 }
 return {positions:new Float32Array(positions),colours:new Float32Array(colours),kind:'triangles' as const,skin:{positions:new Float32Array(skinPositions),colours:new Float32Array(skinColours),opacity}};
}
