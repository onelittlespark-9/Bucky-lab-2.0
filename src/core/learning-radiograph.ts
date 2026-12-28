import {supportApHip} from './ap-hip-support';
import {paRotationGuide,type PaRotationGuide} from './pa-rotation-guide';
import {ABDOMEN_LATERAL_EDGE_FRACTION,paReviewField,FOREARM_OFF_RECEPTOR_MM} from './learning-evidence';
import {regionalScatterModel} from './detector-physics';
import {regionalDetectorCm} from './detector-workspace';
import {ELBOW_PIXELS, loadElbowMesh, poseElbowWithEnvelope, projectElbow, type ElbowModel, type ElbowSettings} from './mesh-elbow';
import {regionalPresetField} from './projection-material-path';
import {RADIOGRAPHIC_POSITIONS} from './radiographic-positions';
import {chestDisplayOrientation, orientRadiograph} from './radiograph-orientation';
import {loadChestSource, loadRegionalMesh, poseRegionalMesh} from './regional-mesh';

export type ReviewImage = 'elbow-clipped' | 'elbow-lateral' | 'elbow-ap' | 'chest-clipped' | 'chest-pa' | 'chest-low-mas' | 'chest-slight-rotation' | 'chest-lower-full' | 'chest-lower-tight' | 'abdomen-lateral-cutoff' | 'abdomen-wide-field' | 'forearm-off-receptor' | 'forearm-recentred' | 'hip-ap-marker';
let elbow: ReturnType<typeof loadElbowMesh> | undefined;
let hip: ReturnType<typeof loadRegionalMesh> | undefined;
let forearm: ReturnType<typeof loadRegionalMesh> | undefined;
let abdomen: ReturnType<typeof loadRegionalMesh> | undefined;
let chest: ReturnType<typeof loadChestSource> | undefined;
const reusable = <T>(load: () => Promise<T>, reset: () => void) => load().catch(error => { reset(); throw error; });
const emptyMesh: ElbowModel = {triangles:[], medial:[0,0,0], lateral:[1,0,0]};

async function projectReviewImage(id: ReviewImage):Promise<{width:number;height:number;pixels:Uint8ClampedArray;rotationGuide?:PaRotationGuide|null}> {
  const isChest = id.startsWith('chest-'), lateral = id==='elbow-lateral'||id==='elbow-clipped';
  const isAbdomen=id.startsWith('abdomen-'),isForearm=id.startsWith('forearm-'),isHip=id==='hip-ap-marker';
  const projection = RADIOGRAPHIC_POSITIONS.find(p=>p.id===(isHip?'hip-ap':isForearm?'forearm-ap':isAbdomen?'abdomen-ap-supine':isChest?'chest-pa-erect':lateral?'elbow-lateral':'elbow-ap'));
  if(!projection) throw new Error('Missing teaching projection');
  const [w,h] = isChest||isAbdomen||isForearm||isHip?regionalDetectorCm(projection).map(cm=>cm*10):[ELBOW_PIXELS.width,ELBOW_PIXELS.height];
  const {kVp,mAs,sidCm,grid}=projection.exposure;
  const paPair=id==='chest-lower-full'||id==='chest-lower-tight';
  // A deliberately low teaching exposure; not a clinical technique recommendation.
  const exposureMAs=id==='chest-low-mas'?mAs/4:mAs;
  const f=regionalPresetField(projection.region);
  const field=paPair?paReviewField(w,h,id==='chest-lower-tight'):id==='abdomen-lateral-cutoff'?{x:w*ABDOMEN_LATERAL_EDGE_FRACTION,y:0,width:w*(1-ABDOMEN_LATERAL_EDGE_FRACTION),height:h}:isChest||isAbdomen
    ? {x:f.x*w/100,y:f.y*h/100,width:f.width*w/100,height:(id==='chest-clipped'?63:f.height)*h/100}
    : id==='elbow-clipped'?{x:20,y:20,width:158,height:200}:{x:20,y:20,width:260,height:200};
  const rotation=id==='chest-slight-rotation'?4:0;
  const settings:ElbowSettings={view:lateral?'Lateral':'AP',flexion:lateral?90:0,rotation,patientX:0,patientY:0,field,kVp,mAs:exposureMAs,sidCm,tubeAngleDeg:projection.tubeAngleDeg,detector:{grid:!!grid,seed:23,scatterStrength:.08}};
  if(isChest){
    const model=await (chest??=reusable(()=>loadChestSource('PA erect'),()=>{chest=undefined;}));
    const posed=poseRegionalMesh(model,'Chest','PA erect',rotation,0,0);
    const technique=paPair?{...settings,detector:{...settings.detector!,scatterModel:regionalScatterModel('Chest','PA erect',model.registration?.sourceKind)}}:settings;
    const result=projectElbow(emptyMesh,technique,posed,{width:w,height:h});
    const flip=!!chestDisplayOrientation(posed,'PA erect')?.flip;
    const rotationGuide=id==='chest-slight-rotation'||id==='chest-pa'
      ?paRotationGuide(model,posed,w,h,technique,flip,result.fieldMask):undefined;
    return {width:w,height:h,pixels:orientRadiograph(result.radiograph,w,h,flip),rotationGuide};
  }
  if(isAbdomen){
    // Match the actual AP abdomen workspace: same registered density,
    // pose transform, receptor and technique. Change one collimator edge, not image pixels.
    const model=await (abdomen??=reusable(()=>loadRegionalMesh('Abdomen',projection.projection),()=>{abdomen=undefined;}));
    const posed=poseRegionalMesh(model,'Abdomen',projection.projection,rotation,0,0);
    const result=projectElbow(emptyMesh,settings,posed,{width:w,height:h});
    return {width:w,height:h,pixels:result.radiograph};
  }
  if(isHip){
    const model=await (hip??=reusable(()=>loadRegionalMesh('Hip'),()=>{hip=undefined;}));
    const raw=poseRegionalMesh(model,'Hip',projection.projection,0,0,0);
    const posed=supportApHip(raw,projection.id,{beam:projection.beam,detectorWidthMm:w,detectorHeightMm:h}).pose;
    const technique={...settings,field:{x:0,y:0,width:w,height:h},detector:{...settings.detector!,scatterModel:regionalScatterModel('Hip',projection.projection,model.registration?.sourceKind)}};
    const result=projectElbow(emptyMesh,technique,posed,{width:w,height:h});
    return {width:w,height:h,pixels:result.radiograph};
  }
  if(isForearm){
    const model=await (forearm??=reusable(()=>loadRegionalMesh('Forearm'),()=>{forearm=undefined;}));
    const y=id==='forearm-off-receptor'?FOREARM_OFF_RECEPTOR_MM:0;
    const posed=poseRegionalMesh(model,'Forearm',projection.projection,0,0,y);
    // Full receptor in both educational images. Recentring moves the real
    // shared anatomy relative to the panel; this is not a post-exposure crop.
    const result=projectElbow(emptyMesh,{...settings,patientY:y,field:{x:0,y:0,width:w,height:h}},posed,{width:w,height:h});
    return {width:w,height:h,pixels:result.radiograph};
  }
  const model=await (elbow??=reusable(loadElbowMesh,()=>{elbow=undefined;}));
  const result=projectElbow(model,settings,poseElbowWithEnvelope(model,settings),{width:w,height:h});
  return {width:w,height:h,pixels:result.radiograph};
}

// The case presets are fixed. Reuse their pixels for matched comparisons and case revisits.
const exposures = new Map<ReviewImage, ReturnType<typeof projectReviewImage>>();
export function reconstructReviewImage(id: ReviewImage){
  let pending=exposures.get(id);
  if(!pending){
    pending=reusable(()=>projectReviewImage(id),()=>{exposures.delete(id);});
    exposures.set(id,pending);
  }
  return pending;
}
