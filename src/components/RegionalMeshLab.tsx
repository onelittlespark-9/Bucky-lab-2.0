import {AnatomyDisplay,POSITIONING_SKIN_OPACITY} from './AnatomyDisplay';
import {supportUprightShoulder} from '../core/upright-shoulder-support';
import {supportApHip} from '../core/ap-hip-support';
import {supportRegisteredFrontalChest} from '../core/frontal-chest-support';
import {SUPPORTED_WRIST_TILT} from '../core/wrist-tilt';
import {seatLongLimbOnTable,seatFootOnTable,supportMeshOnTable} from '../core/mesh-table-support';
import {isRigidLateralSpine,supportRigidLateralSpine,supportUprightCervicalLateral} from '../core/rigid-spine-support';
import {PatientPositionPad} from './PatientPositionPad';
import {CollimationOverlay} from './CollimationOverlay';
import {AcquisitionMode,AbdomenLandmarkCoverage,PaChestFieldReview,ManualFieldControls,RecommendedAOI,ExposureCritique,DirectionalCorrection,type CorrectionSnapshot} from './ManualExposureControls';
import {manualStart,automaticField,closedField,collimationOpen,teachingTarget,type ExposureMode,type Field,type TeachingTarget} from '../core/manual-exposure';
import {useEffect,useMemo,useRef,useState} from 'react';
import {RegionalXrayRoom} from './RegionalXrayRoom';
import {SimulatorCase,TechniqueConsole} from './TechniqueConsole';
import {ExposureReferenceLibrary} from './ExposureReferenceLibrary';
import {loadRegionalMesh,loadRegisteredChestCandidate,defaultChestSource,loadChestSource,type ChestAnatomySource,poseRegionalMesh,regionalDisplayMesh,atlasTorsoDisplay,fullFrontalChestExterior,hasRightApHip,type ApHipSide,type RegionalMesh} from '../core/regional-mesh';
import {type MeshRegion} from '../core/mesh-regions';
import {renderPositioningSurface} from '../core/room-surface-projection';
import {regionalDetectorCm,regionalStartingPatientY,positioningViewport} from '../core/detector-workspace';
import {chestDisplayOrientation,frontalChest,orientRadiograph} from '../core/radiograph-orientation';
import {correctLateralReviewContact} from '../core/lateral-detector-contact';
import {facialContactText} from '../core/facial-contact';
import {regionalScatterModel} from '../core/detector-physics';
import {processChestImage} from '../core/chest-image';
import {projectElbow,type ElbowModel,type ElbowSettings} from '../core/mesh-elbow';
import {assessFemurCapture,femurFieldLabel,femurFieldTarget,femurStartingY,type FemurField} from '../core/femur-fields';
import {FemurFieldReview,type FemurImages} from './FemurFieldReview';
import {PaScapularOverlay,PaScapularReview} from './PaScapularReview';
import {paScapularOverlap} from '../core/pa-scapular-overlap';
import type {RadiographicPosition} from '../core/radiographic-positions';
const noElbow:ElbowModel={triangles:[],medial:[0,0,0],lateral:[1,0,0]};
export function RegionalMeshLab({position,onBack,onAccept}:{position:RadiographicPosition;onBack:()=>void;onAccept?:()=>void}){
 const region=position.region as MeshRegion,torso=region==='Chest'||region==='Abdomen';
 const [dw,dh]=regionalDetectorCm(position),w=dw*10,h=dh*10,isFemur=region==='Femur',startingY=isFemur?femurStartingY('proximal'):regionalStartingPatientY(region);
 const isApHip=position.id==='hip-ap';
 const [hipSide,setHipSide]=useState<ApHipSide>('Left');
 const [femurPart,setFemurPart]=useState<FemurField>('proximal'),[femurImages,setFemurImages]=useState<FemurImages>({});
 const lateralReviewEnabled=import.meta.env.DEV&&position.id==='chest-lateral-erect'&&new URLSearchParams(location.search).get('lateralReview')==='1';
 const sourceReviewEnabled=import.meta.env.DEV&&(lateralReviewEnabled||new URLSearchParams(location.search).get('anatomyReview')==='1');
 const [importError,setImportError]=useState('');
 const [candidateFiles,setCandidateFiles]=useState<File[]>([]),[candidateLoading,setCandidateLoading]=useState(true),[source,setSource]=useState(()=>region==='Chest'?defaultChestSource(position.projection):'atlas' as ChestAnatomySource);
 const [usedAid,setUsedAid]=useState(false);
 const [reviewed,setReviewed]=useState(false),[showScapularOverlay,setShowScapularOverlay]=useState(false);
 const [lastCorrection,setLastCorrection]=useState<CorrectionSnapshot|null>(null);
 const [mode,setMode]=useState<ExposureMode>('preset'),[showAOI,setShowAOI]=useState(false);
 const [model,setModel]=useState<RegionalMesh|null>(null),[error,setError]=useState(''),[retry,setRetry]=useState(0),[exposed,setExposed]=useState(false);
 const [flexion,setFlexion]=useState(position.region==='Knee'&&/lateral/i.test(position.projection)?25:0),[showMuscles,setShowMuscles]=useState(false),[skinOpacity,setSkinOpacity]=useState(POSITIONING_SKIN_OPACITY),[rotation,setRotation]=useState(0),[x,setX]=useState(0),[y,setY]=useState(startingY),[kvp,setKvp]=useState(position.exposure.kVp),[mas,setMas]=useState(position.exposure.mAs),[angle,setAngle]=useState(position.tubeAngleDeg),[sid,setSid]=useState(position.exposure.sidCm);
 const [headExtension,setHeadExtension]=useState(position.pose.headExtension),[faceClearance,setFaceClearance]=useState<number|undefined>();
 const [grid,setGrid]=useState(!!position.exposure.grid),[seed,setSeed]=useState(1);
 const [brightness,setBrightness]=useState(0),[contrast,setContrast]=useState(1),[detail,setDetail]=useState(1);
 const initialField=(mode:ExposureMode)=>{
  const f=mode==='manual'?closedField(w,h):automaticField(w,h);
  return {x:f.x/w*100,y:f.y/h*100,width:f.width/w*100,height:f.height/h*100};
 };
 const [field,setField]=useState(()=>initialField('preset'));
 const automaticPending=useRef(true);
 const wasExposed=useRef(false),canvas=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{let alive=true;setError('');setModel(null);setCandidateLoading(true);setExposed(false);
  const task=region==='Chest'?loadChestSource(position.projection,source):loadRegionalMesh(region,position.projection);
  task.then(m=>{if(alive)setModel(m)}).catch(e=>{if(alive)setError('Anatomy unavailable: '+String(e))}).finally(()=>{if(alive)setCandidateLoading(false)});
  return()=>{alive=false};
 },[region,position.projection,retry,source]);
 const reviewPose=lateralReviewEnabled?model?.registration?.poseReview:undefined;
 const rigidLateralSpine=isRigidLateralSpine(region,position.projection);
 const shoulderAP=position.id==='shoulder-ap';
 const ankleTableSupport=region==='Ankle';
 const wristTilt=region==='Hand'||region==='Wrist';
 const distalArmTable=wristTilt||position.id==='forearm-lateral';
 const resolvedPose=useMemo(()=>{
  if(!model)return null;
  const hinge=model.registration?.hinge;
  const pose=poseRegionalMesh(model,region,position.projection,rotation,x,y,flexion,hinge?.distalLayers,hinge?.pivot,hinge?.axis,hinge?.distalDirection,headExtension,region==='Facial bones'?{widthMm:w,heightMm:h,clearanceMm:faceClearance}:undefined,hipSide);
  // Resolve detector contact before splitting into the visible room, tube-eye
  // preview, teaching geometry and exposure paths.
  const supportGeometry={detectorWidthMm:w,detectorHeightMm:h,beam:position.beam};
  if(position.id==='cspine-lateral')return supportUprightCervicalLateral(pose,supportGeometry);
  if(rigidLateralSpine)return supportRigidLateralSpine(pose,supportGeometry);
  if(position.id==='shoulder-ap')return supportUprightShoulder(pose,supportGeometry);
  if(position.id==='hip-ap')return supportApHip(pose,position.id,supportGeometry);
  if(region==='Chest'&&frontalChest(region,position.projection))return supportRegisteredFrontalChest(pose,supportGeometry,position.projection,model.registration?.sourceKind);
  if(region==='Knee'||region==='Humerus'||ankleTableSupport||distalArmTable)return supportMeshOnTable(pose,supportGeometry);
  if(region==='Femur'||region==='Tibia/fibula')return seatLongLimbOnTable(pose,supportGeometry);
  if(region==='Foot')return seatFootOnTable(pose,supportGeometry);
  return reviewPose?correctLateralReviewContact(pose,supportGeometry):{pose,correctionMm:0};
 },[model,region,position.id,position.projection,rotation,x,y,flexion,headExtension,faceClearance,hipSide,reviewPose,w,h,rigidLateralSpine,ankleTableSupport,distalArmTable,position.beam]);
 const posed=resolvedPose?.pose??null;
 const raisedRoom=reviewPose?.angleDegrees===165;
 const incompletePelvis=position.id==='pelvis-ap';
 const positioningOnly=(position.id==='chest-lateral-erect'&&!reviewPose)||position.id==='cspine-odontoid'||incompletePelvis;
 const canAssess=!positioningOnly&&!reviewPose&&!isFemur;
 const reviewHasForearms=!!reviewPose&&['ta2-1210.l','ta2-1230.l','ta2-1210.r','ta2-1230.r']
  .every(name=>model?.registration?.bones.includes(name));
 const anatomy=useMemo(()=>posed?model?.registration?atlasTorsoDisplay(posed,model.registration,showMuscles,skinOpacity,false,false,!showMuscles):regionalDisplayMesh(posed,showMuscles):null,[posed,showMuscles,skinOpacity,model,torso]);
 // Expand only the 3D room's visible context. The light field, tube-eye
 // preview and exposure all retain the original detector coordinates.
 const sourceContext=!!model?.densityRoomContext&&skinOpacity>0;
 const fullChest=useMemo(()=>posed&&model?.registration?fullFrontalChestExterior(posed,model.registration,position.projection,skinOpacity,anatomy??undefined):null,[posed,model,position.projection,skinOpacity,anatomy]);
 const roomAnatomy=useMemo(()=>fullChest??((raisedRoom||sourceContext)&&posed&&model?.registration
  ?atlasTorsoDisplay(posed,model.registration,showMuscles,skinOpacity,true,false,!showMuscles)
  :anatomy),[fullChest,raisedRoom,sourceContext,posed,model,showMuscles,skinOpacity,anatomy]);
 const viewport=positioningViewport(position,h),displayField=torso?viewport.toViewport(field):field;
 const geometry={sidMm:sid*10,sourceDistanceMm:sid*10,detectorWidthMm:w,detectorHeightMm:h,tubeAngleDeg:angle,beam:position.beam,field};
 const scatterModel=reviewPose?.angleDegrees===165?'transmitted-single-scatter' as const:regionalScatterModel(region,position.projection,model?.registration?.sourceKind);
 const settings:ElbowSettings={view:'AP',flexion:0,rotation,patientX:x,patientY:y,kVp:kvp,mAs:mas,tubeAngleDeg:angle,sidCm:sid,detector:{grid,seed,scatterStrength:.08,scatterModel},field:{x:field.x*w/100,y:field.y*h/100,width:field.width*w/100,height:field.height*h/100}};
 
 const target=useMemo<TeachingTarget|null>(()=>!posed?null:isFemur?femurFieldTarget(posed,model?.registration?.bones??[],femurPart,w,h,sid,angle):teachingTarget(position,posed,w,h,settings,model?.registration?.sourceKind,model?.registration?.bones),[position,posed,model,isFemur,femurPart,w,h,sid,angle,x,y]);
 // Fit once when entering automatic setup (not when the learner drags).
 useEffect(()=>{
  if(!automaticPending.current||mode!=='preset'||!target||candidateLoading)return;
  automaticPending.current=false;
  const f=automaticField(w,h,target);
  setField({x:f.x/w*100,y:f.y/h*100,width:f.width/w*100,height:f.height/h*100});
 },[mode,target,w,h,candidateLoading]);
 const femurCoverage=useMemo(()=>isFemur&&target&&exposed
  ?assessFemurCapture(target.field,settings.field,w,h):null,[isFemur,target,exposed,w,h,field]);
 const orientation=useMemo(()=>posed&&frontalChest(region,position.projection)?chestDisplayOrientation(posed,position.projection):null,[posed,region,position.projection]);
 const result=useMemo(()=>exposed&&posed?projectElbow(noElbow,settings,posed,{width:w,height:h}):null,[exposed,posed,w,h,kvp,mas,angle,field,sid,grid,seed,scatterModel]);
 const scapularReviewReady=!!target?.paChest&&exposed&&reviewed&&mode==='manual'&&!usedAid;
 const scapularReview=useMemo(()=>scapularReviewReady&&posed&&result?paScapularOverlap(posed,w,h,{sidCm:sid,tubeAngleDeg:angle},result.fieldMask):null,
  [scapularReviewReady,posed,result,w,h,sid,angle]);
 const processed=useMemo(()=>exposed&&region==='Chest'&&result&&(brightness!==0||contrast!==1||detail!==1)?processChestImage(result.displayLine,result.fieldMask,w,h,{brightness,contrast,detail,view:posed?.chestView,lateralTransfer:scatterModel}):null,[exposed,region,result,w,h,brightness,contrast,detail,posed?.chestView,scatterModel]);
 const tubeEyeAnatomy=useMemo(()=>posed?.densityPositioningSkin&&model?.registration
  ?atlasTorsoDisplay(posed,model.registration,showMuscles,skinOpacity,false,true,!showMuscles):anatomy,[posed,model,showMuscles,skinOpacity,anatomy]);
 const torsoPreview=useMemo(()=>!exposed&&tubeEyeAnatomy?renderPositioningSurface(tubeEyeAnatomy,geometry,viewport.scale,viewport.offsetYmm):null,[exposed,torso,tubeEyeAnatomy,sid,angle,w,h,viewport.scale,viewport.offsetYmm]);
 useEffect(()=>{const c=canvas.current;if(!c)return;const ctx=c.getContext('2d');if(!ctx)return;
  const preview=!exposed?torsoPreview:null, pixels=exposed?(processed??result?.radiograph):preview?.data;
  c.width=preview?.width??w;c.height=preview?.height??h;
  c.dataset.displayOrientation=exposed&&orientation?'clinical-frontal':'acquisition';c.dataset.displayFlip=String(!!(exposed&&orientation?.flip));
  c.dataset.renderState=pixels?(exposed?'exposed':'positioning'):'unavailable';
  c.dataset.anatomyPixels=String(preview?.visible??0);
  c.dataset.attenuatingPixels=String(exposed&&result?result.lineIntegral.reduce((n,v)=>n+Number(v>.05),0):0);
  if(pixels){const image=ctx.createImageData(c.width,c.height);image.data.set(exposed?orientRadiograph(pixels,w,h,!!orientation?.flip):pixels);ctx.putImageData(image,0,0);}
  if(exposed&&!wasExposed.current&&pixels)c.closest('[data-testid="tube-eye-viewport"]')?.scrollIntoView({block:'start',behavior:'instant'});
  wasExposed.current=exposed;
 },[result,torsoPreview,processed,exposed,w,h,orientation]);
 function chooseSource(next:ChestAnatomySource){
  setCandidateLoading(true);setExposed(false);setError('');setImportError('');setModel(null);setSource(next);setRetry(v=>v+1);
 }
 async function importCandidate(){
  const bin=candidateFiles.find(f=>f.name.endsWith('.bin')),meta=candidateFiles.find(f=>f.name.endsWith('.json'));
  if(!bin||!meta){setImportError('Select both the .bin geometry and its matching .json manifest');return;}
  setCandidateLoading(true);setImportError('');setExposed(false);
  try{setModel(await loadRegisteredChestCandidate(bin,meta,lateralReviewEnabled?position.id:undefined));setError('');}
  catch(e){setImportError(e instanceof Error?e.message:String(e));}finally{setCandidateLoading(false);}
 }
 function switchMode(next:ExposureMode,fresh=false){if(!fresh&&next===mode){if(next==='preset')setUsedAid(true);return;}
  if(fresh)setUsedAid(false);else if(next==='preset')setUsedAid(true);
  setLastCorrection(null);setReviewed(false);setExposed(false);setMode(next);setShowAOI(false);const m=manualStart(w,h);setKvp(next==='manual'?m.kVp:position.exposure.kVp);setMas(next==='manual'?m.mAs:position.exposure.mAs);setSid(next==='manual'?m.sidCm:position.exposure.sidCm);setGrid(next==='manual'?m.grid:!!position.exposure.grid);automaticPending.current=next==='preset';if(next==='preset'){if(isFemur&&rotation!==0)setFemurImages({});setX(0);setY(isFemur?femurStartingY(femurPart):startingY);setRotation(0);setFlexion(region==='Knee'&&/lateral/i.test(position.projection)?25:0);setAngle(position.tubeAngleDeg);setHeadExtension(position.pose.headExtension);setFaceClearance(undefined);}setField(initialField(next));}
 function change(fn:()=>void){setExposed(false);fn()}
 function chooseFemurPart(part:FemurField){
  if(part===femurPart)return;
  change(()=>{setFemurPart(part);setY(femurStartingY(part));automaticPending.current=mode==='preset';setField(initialField(mode));setReviewed(false);});
 }
 function chooseApHipSide(side:ApHipSide){
  if(side===hipSide||!model||!hasRightApHip(model))return;
  setLastCorrection(null);setExposed(false);setReviewed(false);setUsedAid(false);setShowAOI(false);
  automaticPending.current=mode==='preset';setField(initialField(mode));setRotation(0);setX(0);setY(startingY);setAngle(position.tubeAngleDeg);
  setHipSide(side);
 }
 function updateField(f:Field){automaticPending.current=false;change(()=>setField({x:f.x/w*100,y:f.y/h*100,width:f.width/w*100,height:f.height/h*100}));}
 return <section className="sim-workspace" data-testid="regional-workspace" data-shoulder-support-mm={position.id==='shoulder-ap'&&resolvedPose?resolvedPose.correctionMm.toFixed(3):undefined} data-cervical-lateral-support-mm={position.id==='cspine-lateral'&&resolvedPose?resolvedPose.correctionMm.toFixed(3):undefined} data-ap-hip-support-mm={position.id==='hip-ap'?resolvedPose?.correctionMm.toFixed(2):undefined} data-lower-leg-support-mm={region==='Tibia/fibula'&&resolvedPose?resolvedPose.correctionMm.toFixed(3):undefined} data-femur-support-mm={isFemur&&resolvedPose?resolvedPose.correctionMm.toFixed(3):undefined} data-hand-support-mm={region==='Hand'?resolvedPose?.correctionMm.toFixed(2):undefined} data-upper-arm-support-mm={region==='Humerus'?resolvedPose?.correctionMm.toFixed(3):undefined} data-chest-support-mm={resolvedPose&&model?.registration?.sourceKind==='radregistry-credited-candidate'&&frontalChest(region,position.projection)?resolvedPose.correctionMm.toFixed(3):undefined} data-distal-arm-support-mm={distalArmTable&&resolvedPose?resolvedPose.correctionMm.toFixed(3):undefined} data-ankle-support-mm={ankleTableSupport&&resolvedPose?resolvedPose.correctionMm.toFixed(3):undefined} data-foot-support-mm={region==='Foot'&&resolvedPose?resolvedPose.correctionMm.toFixed(3):undefined} data-knee-support-mm={region==='Knee'&&resolvedPose?resolvedPose.correctionMm.toFixed(3):undefined} data-chest-exterior={fullChest?"closed-source":undefined} data-room-context={sourceContext?"same-source-exterior":undefined} data-anatomy-source={model?.registration?.sourceKind??(model?'atlas':'')} data-anatomy-state={candidateLoading?'loading':error?'error':model?'ready':'loading'}><SimulatorCase showGuidance={showAOI} position={position} onBack={onBack} ready={!!model&&!candidateLoading&&!error}/><div className="sim-workspace-grid"><div>
 {error?<div role="alert">{error}<button onClick={()=>setRetry(v=>v+1)}>Retry anatomy</button></div>:!model?<p role="status">Loading regional anatomy…</p>:null}
 {position.id==='chest-lateral-erect'&&!reviewPose&&<p data-testid="anatomy-limit" className="subtle">Positioning practice only: the model does not yet raise the arms or reproduce the diagnostic lateral chest anatomy.</p>}
 {reviewPose&&<p data-testid="lateral-review-pose" className="subtle">Research preview: {reviewPose.angleDegrees===165?'arms raised (165°)':'arms down (0°)'}. Fixed imported pose; not a clinically validated lateral chest. {reviewHasForearms?" Both forearms include the radius and ulna. Elbow flexion, forearm rotation and hand bones are not modelled.":raisedRoom&&" The fitted skin shows the raised arms, but the source does not include forearm or hand bones."}</p>}
 {isFemur&&<section className="manual-acquisition" aria-label="Femur exposure fields">
  <h2>Femur: two overlapping fields</h2>
  <p>One 35 × 43 cm image cannot show both joint ends in this model. Expose the hip end and knee end separately, with overlapping shaft coverage. Selecting an end moves the patient along the detector and resets the light field for the selected acquisition mode. You can still adjust positioning.</p>
  <div className="acquisition-mode-buttons">{(['proximal','distal'] as const).map(part=><button key={part} type="button" aria-pressed={part===femurPart} onClick={()=>chooseFemurPart(part)}>{femurFieldLabel[part]}</button>)}</div>
  <small>Changing axial rotation clears saved fields so the pair represents one rotation.</small>
 </section>}
 {isApHip&&<section className="manual-acquisition" aria-label="AP hip side">
  <h2>Hip side</h2>
  <div className="acquisition-mode-buttons">{(['Left','Right'] as const).map(side=><button key={side} type="button"
   aria-pressed={hipSide===side} disabled={!model||!hasRightApHip(model)}
   onClick={()=>chooseApHipSide(side)}>{side} hip</button>)}</div>
  <small>Both sides use the same bilateral model. Switching sides repositions the patient and resets the light field for the selected acquisition mode. The femur does not rotate independently of the pelvis.</small>
 </section>}
 {incompletePelvis&&<p data-testid="anatomy-limit" className="subtle">Positioning practice only: the source ends through the lower pelvis and upper femurs. Opening the field cannot restore the missing anatomy. Do not use this image to judge coverage or rotation.</p>}
 {position.id==='forearm-lateral'&&<p className="subtle">Check wrist and elbow coverage. The current source rotates the forearm into the lateral view but does not model 90° elbow flexion.</p>}
 {position.id==='cspine-odontoid'&&<p data-testid="anatomy-limit" className="subtle">Positioning practice only: this model cannot open the jaw. Do not use the simulated image to judge odontoid coverage.</p>}
 {sourceReviewEnabled&&region==='Chest'&&<div className="sim-console" aria-label="Chest anatomy source" data-testid="chest-source-panel" data-load-state={candidateLoading?'loading':error?'error':!model?'loading':['registered-ct-candidate','radregistry-credited-candidate','lateral-pose-review'].includes(model?.registration?.sourceKind??'')?'ready':'atlas'}><small>Active model: <strong data-testid="chest-anatomy-source">{reviewPose?'Imported lateral chest research pose':!model?'No active model':model?.registration?.sourceKind==='registered-ct-candidate'?'Registered scan-derived chest (experimental)':model?.registration?.sourceKind==='radregistry-credited-candidate'?'Registered DVC + BodyParts3D chest (experimental)':'Reference atlas'}</strong></small><button type="button" disabled={candidateLoading||model?.registration?.sourceKind==='radregistry-credited-candidate'} onClick={()=>chooseSource('radregistry')}>{candidateLoading?'Loading anatomy…':'Try DVC + BodyParts3D anatomy'}</button><button type="button" disabled={candidateLoading||model?.registration?.sourceKind==='registered-ct-candidate'} onClick={()=>chooseSource('scan')}>{candidateLoading?'Loading registered anatomy…':'Try registered scan anatomy'}</button>{error&&<p data-testid="chest-source-error" role="status">{error}</p>}<button disabled={candidateLoading} onClick={()=>chooseSource('atlas')}>Use reference atlas</button><small>All source models share the room and exposure state. DVC + BodyParts3D uses the upstream sources credited by RadRegistry, not its proprietary fitted model. Experimental anatomy is not clinically approved.</small></div>}
 <AcquisitionMode positioningOnly={!canAssess} assisted={usedAid} onFresh={()=>{if(isFemur){setFemurPart('proximal');setFemurImages({});}setFlexion(position.region==='Knee'&&/lateral/i.test(position.projection)?25:0);setRotation(0);setX(0);setY(startingY);setFaceClearance(undefined);setAngle(position.tubeAngleDeg);switchMode('manual',true)}} mode={mode} showAOI={showAOI} onMode={switchMode} onAOI={v=>{setExposed(false);if(v)setUsedAid(true);setShowAOI(v)}}/>
 <RegionalXrayRoom region={region} projection={position.projection} available={!!model&&!exposed&&!candidateLoading&&!error} exposed={exposed} clinicalFrontal={!!orientation} imageSideLabel={isApHip?hipSide+' hip':undefined} anatomy={roomAnatomy} fullPatientSurface={!!fullChest} fitAnatomy={raisedRoom||sourceContext||isFemur} sourceContext={sourceContext||(rigidLateralSpine&&!!model?.densityRoomContext)} onAngle={v=>change(()=>setAngle(v))} onSid={v=>change(()=>setSid(v))} lockSid={mode==='preset'} geometry={geometry}>{light=><><div data-testid="registered-detector" className={exposed?'exposure-result-frame':undefined} style={{position:'relative',aspectRatio:w+'/'+h,maxWidth:exposed?`min(480px, max(160px, calc(${100*w/h}dvh - ${260*w/h}px)))`:480,margin:'auto',background:'#111e2b',border:'1px solid #7893a8',overflow:'hidden'}}>
  <canvas ref={canvas} width={w} height={h} aria-label={exposed?'Regional skeletal radiograph':'Regional skeletal positioning surface'} style={{width:'100%',height:'100%',display:'block'}}/>
 {scapularReview&&showScapularOverlay&&<PaScapularOverlay data={scapularReview} w={w} h={h} flip={!!orientation?.flip}/>}
 {exposed&&orientation&&<div className="clinical-orientation-labels" data-testid="clinical-orientation-labels" aria-label="Digital orientation labels, not physical exposure markers"><span aria-label="Patient right">R</span><span aria-label="Patient left">L</span></div>}
 {torso&&!exposed&&<div data-testid="physical-receptor" style={{position:'absolute',pointerEvents:'none',left:viewport.receptor.x+'%',top:viewport.receptor.y+'%',width:viewport.receptor.width+'%',height:viewport.receptor.height+'%',border:'1px dashed #a7c0d4',boxSizing:'border-box'}}/>}
 {showAOI&&!exposed&&target&&<RecommendedAOI field={target.field} centering={target.centering} footObliqueBones={target.footObliqueBones} abdomenLandmarks={target.abdomenLandmarks} paChest={target.paChest} w={w} h={h} transform={torso?viewport.toViewport:undefined} basis={target.basis} position={position}/>}
 {!exposed&&model&&!candidateLoading&&!error&&<CollimationOverlay field={settings.field} display={displayField} w={w} h={h} scale={torso?viewport.scale:1} light={light} testId="registered-light-field" onChange={updateField}/>}
 </div>
 {!exposed&&model&&!candidateLoading&&!error&&<PatientPositionPad viewport={canvas} x={x} y={y} w={w} h={h} scale={torso?viewport.scale:1} yDirection={-1} yLimit={isFemur?240:100} onChange={(px,py)=>change(()=>{setX(px);setY(py)})}/>}
 {scapularReview&&target?.paChest&&<PaScapularReview data={scapularReview} target={target.paChest} w={w} h={h} show={showScapularOverlay} onToggle={()=>setShowScapularOverlay(v=>!v)}/>}</>}</RegionalXrayRoom>
 {!exposed&&model&&torsoPreview?.visible===0&&<p role="alert">No anatomy is visible in the current positioning view. Re-centre the patient.</p>}
 {!exposed&&lastCorrection&&<DirectionalCorrection {...lastCorrection} w={w} h={h} previous/>}
 {!exposed&&<ManualFieldControls field={settings.field} w={w} h={h} onChange={updateField}/>}
 {isFemur&&exposed&&result&&<section className="manual-acquisition" aria-label="Femur field review">
  <h3>{femurFieldLabel[femurPart]} image</h3>
  <p data-testid="femur-field-coverage" data-coverage={femurCoverage?.status??'unavailable'}>{!femurCoverage?'The model coverage guide is unavailable for this field.':
   femurCoverage.status==='fits'?'The projected joint end and overlap target fit within the captured detector area.':
   femurCoverage.status==='off-detector'?`The planned target extends past the detector (${femurCoverage.edges.join(', ')}). Reposition the model. Opening the jaws cannot recover it.`:
   `The planned target is cut off by the collimation (${femurCoverage.edges.join(', ')}). Adjust the field before saving.`}</p>
  <button type="button" disabled={femurCoverage?.status!=='fits'} onClick={()=>setFemurImages(images=>({...images,[femurPart]:result.radiograph}))}>Save this field</button>
 </section>}
 {isFemur&&<FemurFieldReview images={femurImages} w={w} h={h} onClear={()=>setFemurImages({})}/>}
 {showAOI&&!exposed&&target?.paChest&&<><PaChestFieldReview target={target.paChest} field={settings.field} w={w} h={h}/><button type="button" disabled={target.field.x<0||target.field.y<0||target.field.x+target.field.width>w||target.field.y+target.field.height>h} onClick={()=>{setUsedAid(true);updateField(target.field)}}>Fit PA chest collimation to guide</button><small>Assisted setup: bring the light field around the apices, lateral rib cage and costophrenic angles. Adjust the patient or detector first if the guide extends beyond the receptor.</small></>}
 {showAOI&&!exposed&&target?.abdomenLandmarks&&<AbdomenLandmarkCoverage landmarks={target.abdomenLandmarks} field={settings.field} w={w} h={h}/>}
 {canAssess&&mode==='manual'&&!usedAid&&exposed&&result&&target&&<ExposureCritique position={position} settings={settings} target={target.field} centering={target.centering} footObliqueBones={target.footObliqueBones} faceContact={posed?.facialContact} basis={target.basis} abdomenLandmarks={target.abdomenLandmarks} paChest={target.paChest} forearmEnds={target.forearmEnds} lowerLegEnds={target.lowerLegEnds} w={w} h={h} result={result} reviewed={reviewed} onReview={()=>{setLastCorrection({target:target.field,field:settings.field,footObliqueBones:target.footObliqueBones,lowerLegEnds:target.lowerLegEnds});setReviewed(true)}}/>}
 {sourceReviewEnabled&&region==='Chest'&&<details><summary>Registered chest anatomy review (experimental)</summary><p>{lateralReviewEnabled?"Import one screened rest or raised pose: select its geometry .bin and matching .json manifest.":"Import the paired chest.bin and chest.json from the scan or RadRegistry-credited anatomy workflow."} This replaces the entire regional model for this session, not individual atlas organs.</p><input aria-label="Registered scan candidate files" type="file" accept=".bin,.json" multiple onChange={e=>setCandidateFiles(Array.from(e.target.files??[]))}/><button disabled={candidateLoading||candidateFiles.length!==2} onClick={()=>void importCandidate()}>{candidateLoading?'Checking geometry…':'Load review candidate'}</button><button disabled={candidateLoading} onClick={()=>chooseSource('atlas')}>Restore atlas</button>{importError&&<p role="alert" data-testid="chest-import-error">{importError}</p>}</details>}
 {isFemur&&<small>Thigh contour adapted from the <a href="https://www.makehumancommunity.org/about/license.html">MakeHuman body surface (CC0)</a>, fitted to the shared simulation anatomy.</small>}
 {reviewPose?<small>Research pose: DVC skeleton, BodyParts3D organs and a fitted MakeHuman skin share one positioned geometry. <a href="/anatomy/radregistry-chest/SOURCE.txt">Anatomy credits and licences</a> · <a href="https://github.com/makehumancommunity/makehuman">MakeHuman source</a>. Fixed shoulder pose; not clinical. {scatterModel&&'Experimental detector scatter and lateral display enabled for the raised-arm pack only.'}</small>:model?.registration?.sourceKind==='registered-regional-density'?<small>TotalSegmentator s1397 / PyVista · CC BY 4.0 · <a href="https://doi.org/10.5281/zenodo.10047292">Source and citation</a> · patient surface and attenuation share the same source density grid and pose. Rigid source pose; joint or spinal flexion is not simulated in this density model. Educational physics and clinical coverage review pending.</small>:model?.registration?.sourceKind==='radregistry-credited-candidate'?<small>Data Value Consulting and BodyParts3D 4.3 · CC BY-SA 4.0 and CC BY-SA 2.1 Japan · <a href="https://github.com/lucgrn3/anatomy-models">Skeletal source and credits</a> · <a href="https://github.com/olivercase/body_parts_3d_api">BodyParts3D source</a> · <a href="/anatomy/radregistry-chest/SOURCE.txt">Combined model attribution</a> · registered source skin, organs and qualified pulmonary arterial and venous segments, not fitted MakeHuman or articulated shoulders. Clinical review pending.</small>:model?.registration?.sourceKind==='registered-ct-candidate'?<small>TotalSegmentator s1397 · CC BY 4.0 · <a href="https://doi.org/10.5281/zenodo.10047292">Source and citation</a> · source segmentation masks; HU-derived body, fat and lung density classes (not independently annotated vessels), static scan pose; clinical projection validation pending.</small>:torso?<small>Open Anatomy 3D / BodyParts3D reference male anatomy · registered skin, organs and bones {region==='Chest'&&<>· <a href="/anatomy/open-atlas/HRA-LUNG.txt">HRA lung source</a> · <a href="/anatomy/open-atlas/HRA-HEART.txt">HRA heart source</a> (approximate rib-cage fit) · synthetic intrapulmonary vessel supplement (not segmented patient anatomy) · three-energy primary attenuation model, approximate scatter and quantum noise, not calibrated</>} · educational tissue attenuation, fixed torso pose, not a clinical image. <a href="/anatomy/open-atlas/ATTRIBUTION.md">Source and attribution</a> · <a href="/anatomy/open-atlas/LICENSE-MODELS.md">CC BY 4.0</a>.</small>:<small>Atlas-derived bones, muscles and available connective structures · approximate attenuation and joint deformation. Derived synthetic outer soft-tissue envelope and adipose-equivalent attenuation, not segmented skin/fat or patient-specific anatomy. Clinical projection validation outstanding. <a href="/anatomy/radregistry-source/SOURCE.txt">Source and attribution</a> · <a href="/anatomy/radregistry-source/LICENSE">CC BY-SA 4.0</a>.</small>}
 {!exposed&&rigidLateralSpine&&model?.abdomenDensity&&<p className="subtle" data-testid="rigid-spine-arm-limit">The arms retain their scan position and cannot be repositioned. This model does not show the arm setup to copy for a lateral spine examination.</p>}
 {!exposed&&model?.registration?.materials?.includes('envelope')&&<AnatomyDisplay opacity={skinOpacity} onOpacity={setSkinOpacity}>
  {model.abdomenDensity&&<p className="subtle">{sourceContext?'The 3D room shows the available exterior from the same scan. The bones shown are limited to the selected region.':'This is regional anatomy. The flat ends show the limits of the source crop.'}</p>}
 </AnatomyDisplay>}
 {shoulderAP&&<p className="subtle" data-testid="shoulder-arm-rotation-limit">Patient rotation turns the whole model. This view does not rotate the upper arm independently, so it cannot show the difference between internal and external arm rotation. You can still practise centring, collimation and exposure.</p>}
 {shoulderAP&&showAOI&&!exposed&&target?.centering&&<p className="subtle" data-testid="shoulder-guide-caption">In the tube’s-eye view, the cross follows the model’s shoulder joint. The dashed box is only a coverage guide. In clinical positioning the centring landmark is just below the coracoid.</p>}
 <div className="stage-actions">{!exposed&&!model?.abdomenDensity&&skinOpacity<1&&<button type="button" onClick={()=>setShowMuscles(v=>!v)}>{showMuscles?'Show bones only':'Show muscles'}</button>}</div><details open><summary>Positioning adjustments</summary>{model?.registration?.hinge&&<><label>{wristTilt?'Wrist tilt (°)':'Joint flexion (°)'}<input aria-label="Regional joint flexion" aria-describedby={wristTilt?'wrist-tilt-limit':undefined} type="range" min={wristTilt?SUPPORTED_WRIST_TILT.min:region==='Knee'?0:-35} max={wristTilt?SUPPORTED_WRIST_TILT.max:region==='Knee'?110:60} value={flexion} onChange={e=>change(()=>setFlexion(+e.target.value))}/><output>{flexion}°</output></label>{wristTilt&&<small id="wrist-tilt-limit">Limited to this model’s supported range. The small wrist bones move together here, not independently.</small>}</>}{region==='Facial bones'&&<label>Head extension (°)<input aria-label="Head extension" type="range" min={-20} max={65} value={headExtension} onChange={e=>change(()=>setHeadExtension(+e.target.value))}/><output>{headExtension}°</output></label>}{region==='Facial bones'&&<><label>Head clearance (mm)<input aria-label="Head clearance (mm)" type="range" min={0} max={40} value={faceClearance??8} onChange={e=>change(()=>setFaceClearance(+e.target.value))}/><output>{faceClearance===0?'Closest safe position':(faceClearance??8)+' mm'}</output></label>{showAOI&&posed?.facialContact&&<small data-testid="facial-contact-guide">{facialContactText(posed.facialContact)} Values are model estimates. Head extension is a model angle, not a measured anatomical baseline.</small>}</>}<label>{shoulderAP||isApHip?'Patient rotation (°)':'Rotation (°)'}<input type="range" min="-45" max="45" value={rotation} onChange={e=>change(()=>{const next=+e.target.value;if(isFemur&&next!==rotation)setFemurImages({});setRotation(next);})}/></label><label>Horizontal position (mm)<input type="range" min="-100" max="100" value={x} onChange={e=>change(()=>setX(+e.target.value))}/></label><label>Vertical position (mm)<input type="range" min={isFemur?-240:-100} max={isFemur?240:100} value={y} onChange={e=>change(()=>setY(+e.target.value))}/></label></details>
 <button onClick={()=>setExposed(false)}>Position patient</button>
 {exposed&&region==='Chest'&&<section className="sim-console" aria-label="Chest image processing"><div className="sim-console-title">CHEST IMAGE PROCESSING</div><label>Brightness <output>{brightness}</output><input aria-label="Chest brightness" type="range" min="-30" max="30" step="1" value={brightness} onChange={e=>setBrightness(+e.target.value)}/></label><label>Contrast <output>{contrast.toFixed(2)}</output><input aria-label="Chest contrast" type="range" min=".65" max="1.5" step=".05" value={contrast} onChange={e=>setContrast(+e.target.value)}/></label><label>Local detail <output>{detail.toFixed(1)}</output><input aria-label="Chest detail" type="range" min="0" max="1.6" step=".1" value={detail} onChange={e=>setDetail(+e.target.value)}/></label><button onClick={()=>{setBrightness(0);setContrast(1);setDetail(1)}}>Reset chest processing</button><small>Post-processing only; does not alter the exposure, anatomy or collimation. Normalised display density is separate from detector fluence. Detail is limited to the active anatomical source: registered scan-derived density classes, DVC + BodyParts3D segmental pulmonary arteries and veins, or the reference atlas with labelled synthetic vessel supplement.</small></section>}
 {canAssess&&exposed&&mode==='manual'&&!usedAid&&reviewed&&<details><summary>Compare with clinical reference</summary><ExposureReferenceLibrary key={position.id} initialId={position.id} mode="review"/></details>}
 </div><div><TechniqueConsole doseField={settings.field} doseResult={result} showDetectorReadout={mode==='preset'||usedAid||reviewed} mode={mode} position={position} kvp={kvp} mas={mas} sid={sid} grid={grid} onGrid={v=>change(()=>setGrid(v))} onSid={v=>change(()=>setSid(v))} onKvp={v=>change(()=>setKvp(v))} onMas={v=>change(()=>setMas(v))} unavailable={!!error} ready={!!model&&!error&&!candidateLoading} exposed={exposed} reviewOnly={!canAssess} reviewStatus={isFemur?'Review this femur field · no whole-exam credit':positioningOnly?'Positioning preview · no image assessment or practice credit':undefined} onAccept={onAccept} onRepeat={()=>setExposed(false)} onExpose={()=>{if(!collimationOpen(field))return;setLastCorrection(null);setReviewed(false);setShowScapularOverlay(false);if(mode==='preset')setUsedAid(true);setSeed(v=>v+1);setExposed(true)}}/>{showAOI&&<details><summary>Projection guidance</summary><ul>{position.patientInstructions.map((s,i)=><li key={i}>{s}</li>)}</ul></details>}</div></div></section>;
}
