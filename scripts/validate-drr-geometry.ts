import{detectorGeometry,projectVolume}from'../src/core/drr';
import type{TeachingVolume}from'../src/core/teaching-volume';
import{createAcquisitionState,projectionOptions}from'../src/core/acquisition-geometry';
import{RADIOGRAPHIC_POSITIONS}from'../src/core/radiographic-positions';
const manifest={dimensions:[117,91,105],spacingMm:[3,3,3.0054945055]} as any;
const volume={source:{manifest}} as TeachingVolume;
const near=detectorGeometry(volume,{view:'PA',kVp:125,mAs:2,sidCm:100}),far=detectorGeometry(volume,{view:'PA',kVp:125,mAs:2,sidCm:180});
if(!(near.magnification>far.magnification&&near.inverseSquare>far.inverseSquare))throw new Error('DRR SID geometry regression: shorter SID must increase magnification and detector fluence');
if(!(far.magnification>1&&Number.isFinite(far.magnification)))throw new Error('DRR magnification must be finite and > 1');
const airVolume={source:{manifest:{dimensions:[20,20,30],spacingMm:[2,2,2]}},huAt:()=>-1000}as unknown as TeachingVolume;
const air=projectVolume(airVolume,{kVp:125,mAs:2,sidCm:180,view:'PA',seed:17,collimation:{left:0,right:0,top:0,bottom:0}});
const detectorCoverage=air.pixels.filter(value=>value>8).length/air.pixels.length;
if(detectorCoverage<.99)throw new Error(`DRR exposed-air regression: detector coverage ${(detectorCoverage*100).toFixed(1)}% must exceed 99%`);
const pa=RADIOGRAPHIC_POSITIONS.find(position=>position.region==='Chest'&&position.projection.toUpperCase().startsWith('PA'))!;
const paField=(1-(pa.startingField.left+pa.startingField.right)/100)*(1-(pa.startingField.top+pa.startingField.bottom)/100);
if(paField<.06||paField>.14)throw new Error(`PA chest positioning field ${(paField*100).toFixed(1)}% must remain anchored to the thorax in the whole-patient view`);
const state=createAcquisitionState({position:pa,patientSex:'male',bodyYawDeg:pa.pose.bodyYaw+7,patientXPercent:3,patientYPercent:-2,beamXPercent:pa.startingField.centreX+3,beamYPercent:pa.startingField.centreY+2,tubeAngleDeg:4,sidCm:180,kVp:125,mAs:2,collimation:pa.startingField}),options=projectionOptions(state);
if(state.examination.view!=='PA'||state.source.positionMm[1]<=0||state.detector.normal[1]<=0)throw new Error('PA acquisition state must place source and detector normal on the anterior axis');
if(options.rotationDeg!==7||!Number.isFinite(options.centreXPercent)||!Number.isFinite(options.centreYPercent)||Math.abs(options.centreXPercent!)<1||Math.abs(options.centreYPercent!)<1)throw new Error('DRR options must preserve relative patient rotation and mapped beam-to-patient displacement');
if(options.detectorWidthCm!==35||options.detectorHeightCm!==43||options.kVp!==125||options.mAs!==2)throw new Error('DRR options must preserve detector and exposure state');
const tissueManifest={dimensions:[117,91,105],spacingMm:[3,3,3.0054945055]} as any;
const tissue={source:{manifest:tissueManifest},huAt:(x:number,y:number,z:number)=>x>8&&x<108&&y>8&&y<82&&z>5&&z<100?0:-1000}as unknown as TeachingVolume;
const chest=projectVolume(tissue,{kVp:125,mAs:2,sidCm:180,view:'PA',seed:17,collimation:{left:18,right:18,top:13,bottom:17},centreYPercent:-8});
if(!chest.anatomyBounds||chest.anatomyBounds.width/chest.width<.45||chest.anatomyBounds.height/chest.height<.45)throw new Error('DRR anatomy footprint regression: chest-sized anatomy must retain a substantial physical detector footprint');
const chestAspect=chest.anatomyBounds.width/chest.anatomyBounds.height,detectorAspect=chest.width/chest.height;if(chestAspect<.55||chestAspect>1.65)throw new Error(`DRR anatomy aspect regression: ${chestAspect.toFixed(2)}`);if(chest.anatomyFraction<.08)throw new Error(`DRR anatomy occupancy regression: ${(chest.anatomyFraction*100).toFixed(1)}%`);

const centre=chest.pixels[Math.floor(chest.height/2)*chest.width+Math.floor(chest.width/2)],corner=chest.pixels[Math.floor(chest.height*.12)*chest.width+Math.floor(chest.width*.12)];
if(centre<=corner+8)throw new Error('DRR polarity regression: attenuating central anatomy must render brighter than exposed air');
const shifted=projectVolume(tissue,{kVp:125,mAs:2,sidCm:180,view:'PA',seed:17,patientXPercent:12,patientYPercent:8,collimation:{left:18,right:18,top:13,bottom:17},centreYPercent:-8});
if(!shifted.anatomyBounds||!chest.anatomyBounds)throw new Error('Patient translation validation requires anatomy bounds');
if(Math.abs(shifted.anatomyBounds.left-chest.anatomyBounds.left)<3&&Math.abs(shifted.anatomyBounds.top-chest.anatomyBounds.top)<3)throw new Error('Patient translation is not represented in the generated DRR');
console.log('Validated DRR geometry invariants.');

const contrast=projectVolume(tissue,{kVp:125,mAs:2,sidCm:180,view:'PA',seed:17,collimation:{left:18,right:18,top:13,bottom:17},centreYPercent:-8});
const vals=Array.from(contrast.pixels).filter(v=>v>8).sort((a,b)=>a-b),p=(q:number)=>vals[Math.min(vals.length-1,Math.floor((vals.length-1)*q))]??0;
if(p(.95)-p(.05)<45)throw new Error(`DRR display contrast regression: P95-P05=${p(.95)-p(.05)}`);
if(p(.95)>=245&&p(.5)>=235)throw new Error('DRR display saturation regression: chest image is predominantly clipped white');

const paNeutral=createAcquisitionState({position:pa,patientSex:'male',bodyYawDeg:pa.pose.bodyYaw,patientXPercent:0,patientYPercent:0,beamXPercent:pa.startingField.centreX,beamYPercent:pa.startingField.centreY,tubeAngleDeg:pa.tubeAngleDeg,sidCm:pa.exposure.sidCm,kVp:pa.exposure.kVp,mAs:pa.exposure.mAs,collimation:pa.startingField});
if(projectionOptions(paNeutral).rotationDeg!==0)throw new Error('PA preset yaw must project as zero relative rotation; projection view already encodes PA orientation');
const paRotated=createAcquisitionState({position:pa,patientSex:'male',bodyYawDeg:pa.pose.bodyYaw+12,patientXPercent:0,patientYPercent:0,beamXPercent:pa.startingField.centreX,beamYPercent:pa.startingField.centreY,tubeAngleDeg:pa.tubeAngleDeg,sidCm:pa.exposure.sidCm,kVp:pa.exposure.kVp,mAs:pa.exposure.mAs,collimation:pa.startingField});
if(projectionOptions(paRotated).rotationDeg!==12)throw new Error('Patient rotation must be measured relative to the projection preset');

const defaultMapped=projectionOptions(createAcquisitionState({position:pa,patientSex:'male',bodyYawDeg:pa.pose.bodyYaw,patientXPercent:0,patientYPercent:0,beamXPercent:pa.startingField.centreX,beamYPercent:pa.startingField.centreY,tubeAngleDeg:pa.tubeAngleDeg,sidCm:pa.exposure.sidCm,kVp:pa.exposure.kVp,mAs:pa.exposure.mAs,collimation:pa.startingField}));
if(Math.abs(defaultMapped.centreXPercent??99)>.001||Math.abs(defaultMapped.centreYPercent??99)>.001)throw new Error('Default PA chest field must map to the centre of the dedicated chest CT');
if(Object.values(defaultMapped.collimation??{}).some(v=>Math.abs(v)>.001))throw new Error('Default PA chest field must expose the full dedicated chest CT rather than inherit whole-body screen margins');
const halfW=(100-pa.startingField.left-pa.startingField.right)/2,halfH=(100-pa.startingField.top-pa.startingField.bottom)/2,cx=pa.startingField.left+(100-pa.startingField.left-pa.startingField.right)/2,cy=pa.startingField.top+(100-pa.startingField.top-pa.startingField.bottom)/2,halfField={left:cx-halfW/2,right:100-(cx+halfW/2),top:cy-halfH/2,bottom:100-(cy+halfH/2)};
const tightMapped=projectionOptions(createAcquisitionState({position:pa,patientSex:'male',bodyYawDeg:pa.pose.bodyYaw,patientXPercent:0,patientYPercent:0,beamXPercent:0,beamYPercent:0,tubeAngleDeg:0,sidCm:180,kVp:125,mAs:2,collimation:halfField}));
if((tightMapped.collimation?.left??0)<20||(tightMapped.collimation?.right??0)<20||(tightMapped.collimation?.top??0)<20||(tightMapped.collimation?.bottom??0)<20)throw new Error('Tighter light-field collimation must become a centred regional detector crop');

const regionalGeometry={sourceBounds:{x0:27,x1:143,y0:27,y1:117,z0:84,z1:188},sourcePatient:{dimensions:[160,160,273] as [number,number,number]},sourceAnchors:{headZ:225,pelvisZ:39,leftShoulderX:55,rightShoulderX:105}};
const screenRegistration={headY:12,pelvisY:58,leftShoulderX:36,rightShoulderX:64};
const visualCentreY=pa.startingField.top+(100-pa.startingField.top-pa.startingField.bottom)/2+pa.startingField.centreY,visualCentreX=pa.startingField.left+(100-pa.startingField.left-pa.startingField.right)/2+pa.startingField.centreX;
const mappedDefault=projectionOptions(createAcquisitionState({position:pa,patientSex:'male',bodyYawDeg:pa.pose.bodyYaw,patientXPercent:0,patientYPercent:0,beamXPercent:pa.startingField.centreX,beamYPercent:pa.startingField.centreY,tubeAngleDeg:0,sidCm:180,kVp:125,mAs:2,collimation:pa.startingField,regionalGeometry,screenRegistration}));
if(!mappedDefault.sourceCentreVoxel)throw new Error('Regional X-ray acquisition must carry a source-patient CT target');
const expectedZ=225+(visualCentreY-12)/(58-12)*(39-225),expectedX=55+(visualCentreX-36)/(64-36)*(105-55);
if(Math.abs(mappedDefault.sourceCentreVoxel[2]-expectedZ)>1||Math.abs(mappedDefault.sourceCentreVoxel[0]-expectedX)>1)throw new Error('PA chest target must be registered from displayed patient landmarks into source CT landmarks');
const highField=projectionOptions(createAcquisitionState({position:pa,patientSex:'male',bodyYawDeg:pa.pose.bodyYaw,patientXPercent:0,patientYPercent:0,beamXPercent:pa.startingField.centreX,beamYPercent:pa.startingField.centreY-12,tubeAngleDeg:0,sidCm:180,kVp:125,mAs:2,collimation:pa.startingField,regionalGeometry,screenRegistration}));
if(!highField.sourceCentreVoxel||highField.sourceCentreVoxel[2]<=mappedDefault.sourceCentreVoxel[2]+35)throw new Error('Moving the light field superiorly on the rendered patient must move the DRR target superiorly in source CT');
const lowField=projectionOptions(createAcquisitionState({position:pa,patientSex:'male',bodyYawDeg:pa.pose.bodyYaw,patientXPercent:0,patientYPercent:0,beamXPercent:pa.startingField.centreX,beamYPercent:pa.startingField.centreY+12,tubeAngleDeg:0,sidCm:180,kVp:125,mAs:2,collimation:pa.startingField,regionalGeometry,screenRegistration}));
if(!lowField.sourceCentreVoxel||lowField.sourceCentreVoxel[2]>=mappedDefault.sourceCentreVoxel[2]-35)throw new Error('Moving the light field inferiorly on the rendered patient must move the DRR target inferiorly in source CT');

const targetA=projectVolume(tissue,{kVp:125,mAs:2,sidCm:180,view:'PA',seed:17,collimation:{left:0,right:0,top:0,bottom:0},sourceCentreVoxel:[58,45,30]});
const targetB=projectVolume(tissue,{kVp:125,mAs:2,sidCm:180,view:'PA',seed:17,collimation:{left:0,right:0,top:0,bottom:0},sourceCentreVoxel:[58,45,75]});
let changed=0,totalDelta=0;for(let i=0;i<targetA.pixels.length;i++){const d=Math.abs(targetA.pixels[i]-targetB.pixels[i]);totalDelta+=d;if(d>8)changed++}
if(changed/targetA.pixels.length<.08||totalDelta/targetA.pixels.length<3)throw new Error('DRR sourceCentreVoxel regression: moving the mapped anatomical target must materially change the radiograph');

// Short SID must not be silently clamped to the old 90 cm floor.
const sid70=detectorGeometry(volume,{view:'PA',kVp:60,mAs:2,sidCm:70});
const sid90=detectorGeometry(volume,{view:'PA',kVp:60,mAs:2,sidCm:90});
if(sid70.sidMm!==700||sid70.inverseSquare<=sid90.inverseSquare)throw new Error('Short SID geometry regression');
// Verify patient translation along the horizontal axis of a lateral detector.
const lateralBase=projectVolume(tissue,{view:'LATERAL',kVp:125,mAs:2,sidCm:180,seed:17});
const lateralShift=projectVolume(tissue,{view:'LATERAL',kVp:125,mAs:2,sidCm:180,seed:17,patientXPercent:15});
if(!lateralBase.anatomyBounds||!lateralShift.anatomyBounds||Math.abs(lateralBase.anatomyBounds.left-lateralShift.anatomyBounds.left)<3)throw new Error('Lateral detector translation regression');

import {registeredSegmentSampler,inverseJointPoint} from '../src/core/articulated-patient';
const segment={id:'test-distal-limb',joint:'leftElbow' as const,pivotMm:[0,0,0] as const,boundsMm:{min:[0,0,0] as const,max:[0,0,20] as const}};
const sourceSample=(x:number,y:number,z:number)=>x===0&&y===0&&z>=0&&z<=10?1000:-1000;
const extendedSampler=registeredSegmentSampler(segment,[0,0,0],[1,1,2],sourceSample);
const flexedSampler=registeredSegmentSampler(segment,[90,0,0],[1,1,2],sourceSample);
if(extendedSampler(0,0,8)!==1000||flexedSampler(0,0,8)!==-1000||flexedSampler(0,-16,0)!==1000)throw Error('Physical joint attenuation transformation regression');
const inverseMappedPoint=inverseJointPoint([0,-16,0],[0,0,0],[90,0,0]);
if(Math.abs(inverseMappedPoint[2]-16)>1e-6)throw Error('Physical joint inverse mapping regression');
console.log('Validated registered segment inverse sampling with anisotropic voxels.');

import {poseTeachingVolume} from '../src/core/teaching-volume';
const jointTestBase={source:{manifest:{dimensions:[64,64,64],spacingMm:[2,2,2]}},provenance:'bucky-lab-synthetic',pathologies:[],huAt:(x:number,y:number,z:number)=>x>=28&&x<=36&&y>=28&&y<=36&&z>=32&&z<=52?1000:-1000} as unknown as TeachingVolume;
const jointLabels=new Uint16Array(64*64*64);
for(let z=33;z<=52;z++)for(let y=28;y<=36;y++)for(let x=28;x<=36;x++)jointLabels[(z*64+y)*64+x]=1;
const jointPose=poseTeachingVolume(jointTestBase,jointLabels,[{label:1,chain:[{pivotMm:[64,64,64],rotation:[90,0,0]}]}]);
if(jointPose.huAt(32,32,48)!==-1000||jointPose.huAt(32,16,32)!==1000||jointPose.huAt(32,32,32)!==1000)throw Error('Posed attenuation must remove old segment, move distal anatomy and retain stationary anatomy');
const jointOptions={view:'LATERAL' as const,kVp:60,mAs:3,sidCm:110,seed:17,stepVoxels:3,detectorWidthCm:24,detectorHeightCm:24};
const jointOriginalImage=projectVolume(jointTestBase,jointOptions),jointPosedImage=projectVolume(jointPose,jointOptions);
const jointDelta=jointOriginalImage.pixels.reduce((sum,v,i)=>sum+Math.abs(v-jointPosedImage.pixels[i]),0)/jointOriginalImage.pixels.length;
if(jointDelta<1)throw Error('Joint pose must materially change ray-traced radiograph');
console.log('Validated label-driven attenuation deformation and ray-traced joint projection change.');

import {detectorField,detectorMask,workspaceProjection} from '../src/core/detector-workspace';
import {latestRadiograph} from '../src/core/radiograph-image';
for(const position of RADIOGRAPHIC_POSITIONS){
 const p=position.startingField, f=detectorField(position,p,p.centreX,p.centreY);
 if(f.x!==0||f.y!==0||Math.abs(f.width-100)>1e-8||Math.abs(f.height-100)>1e-8)throw Error('Preset detector mapping failed: '+position.id);
}
const fixedInput={position:pa,patientSex:'male' as const,bodyYawDeg:pa.pose.bodyYaw,patientXPercent:0,patientYPercent:0,beamXPercent:pa.startingField.centreX,beamYPercent:pa.startingField.centreY,tubeAngleDeg:0,sidCm:180,kVp:125,mAs:2,collimation:pa.startingField,regionalGeometry};
const fixed=workspaceProjection(fixedInput),moved=workspaceProjection({...fixedInput,beamYPercent:fixedInput.beamYPercent-7});
if(JSON.stringify(fixed.sourceCentreVoxel)!==JSON.stringify(moved.sourceCentreVoxel))throw Error('Moving collimator must not move detector centre');
if((moved.collimation?.top??0)<=0||moved.collimation?.bottom!==0)throw Error('Superior field motion must clip the displayed lower detector');
const upperMask=detectorMask({x:0,y:0,width:100,height:50});
if(upperMask.top!==50||upperMask.bottom!==0)throw Error('Screen-to-ray row flip regression');
const upper=projectVolume(tissue,{view:'PA',kVp:125,mAs:2,sidCm:180,collimation:upperMask});
if(!upper.pixels.subarray(0,Math.floor(upper.height/2)*upper.width).some(v=>v>8)||upper.pixels.subarray(Math.ceil(upper.height/2)*upper.width).some(v=>v!==8))throw Error('Actual exposure must mask the displayed inferior half');
const last=latestRadiograph(),surface=projectVolume(tissue,{view:'PA',kVp:125,mAs:2,sidCm:180,surfacePreview:true,stepVoxels:1});
if(!surface.surfaceDepth||!surface.surfaceDepth.some(v=>v>=0)||!surface.surfaceDepth.some(v=>v<0))throw Error('Regional surface must contain visible tissue and uncovered detector');
if(latestRadiograph()!==last)throw Error('Positioning preview must never replace the last exposure');
console.log('Validated fixed detector presets, collimator independence, row orientation and attenuation surface preview.');

import {readFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {decodeElbowMesh,addElbowMuscles} from '../src/core/mesh-elbow-source';
import {projectElbow,hingePoint,type ElbowSettings} from '../src/core/mesh-elbow';
await MeshoptDecoder.ready;
const meshBytes=await readFile('public/anatomy/radregistry-source/bones.glb');
const gltf=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(meshBytes.buffer.slice(meshBytes.byteOffset,meshBytes.byteOffset+meshBytes.byteLength) as ArrayBuffer,'');
const elbow=await decodeElbowMesh(gltf,JSON.parse(await readFile('public/anatomy/radregistry-source/index.json','utf8')));
if(new Set(elbow.triangles.map(t=>t.bone)).size!==3)throw Error('Elbow model must contain exactly the three source bones');
const testPoint=elbow.triangles.find(t=>t.bone===1)!.points[0],movedPoint=hingePoint(testPoint,elbow.medial,elbow.lateral,90);
const distance=(a:number[],b:number[])=>Math.hypot(...a.map((v,i)=>v-b[i]));
if(Math.abs(distance(testPoint,elbow.medial)-distance(movedPoint,elbow.medial))>1e-6)throw Error('Hinge must preserve physical bone geometry');
const elbowSettings:ElbowSettings={view:'Lateral',flexion:0,rotation:0,patientX:0,patientY:0,field:{x:0,y:0,width:300,height:240},kVp:57,mAs:3};
const extended=projectElbow(elbow,elbowSettings),flexed=projectElbow(elbow,{...elbowSettings,flexion:90});
if(!flexed.surface.some((v,i)=>i%4===3&&v>0)||!flexed.radiograph.some((v,i)=>i%4===0&&v>60))throw Error('Actual model must produce nonempty surface and bone attenuation');
if(extended.surface.every((v,i)=>v===flexed.surface[i])||extended.radiograph.every((v,i)=>v===flexed.radiograph[i]))throw Error('Joint flexion must change both surface and exposure');
console.log('Validated three licensed elbow meshes, rigid hinge, shared surface and skeletal projection.');

import {roomBeam} from '../src/core/room-geometry';
import {regionalDetectorCm} from '../src/core/detector-workspace';
const roomGeometry={sidMm:1800,sourceDistanceMm:1650,detectorWidthMm:350,detectorHeightMm:430,tubeAngleDeg:15,beam:'horizontal' as const,field:{x:10,y:20,width:80,height:60}};
const roomRay=roomBeam(roomGeometry);
if(Math.abs(roomRay.sourceOffsetMm-1650*Math.tan(Math.PI/12))>1e-6||roomRay.fieldWidthMm!==280||Math.abs(roomRay.fieldHeightMm-258)>1e-6)throw Error('Room depiction must use acquisition field dimensions and source offset');
const shoulder=RADIOGRAPHIC_POSITIONS.find(p=>p.region==='Shoulder')!;
const shoulderRoom=workspaceProjection({...fixedInput,position:shoulder,collimation:shoulder.startingField,beamXPercent:shoulder.startingField.centreX,beamYPercent:shoulder.startingField.centreY});
const [shoulderW,shoulderH]=regionalDetectorCm(shoulder);
if(shoulderRoom.detectorWidthCm!==shoulderW||shoulderRoom.detectorHeightCm!==shoulderH||Math.min(shoulderW,shoulderH)!==24)throw Error('Regional detector must be shared by room and projection');
const angledElbow=projectElbow(elbow,{...elbowSettings,flexion:90,tubeAngleDeg:20});
if(angledElbow.surface.every((v,i)=>v===flexed.surface[i])||angledElbow.radiograph.every((v,i)=>v===flexed.radiograph[i]))throw Error('Tube angle must change both elbow view and exposure');
console.log('Validated shared room geometry, regional receptor dimensions and skeletal tube angle.');

import {elbowPhysicalPoint} from '../src/core/mesh-elbow';
import {elbowRoomAnatomy,volumeRoomAnatomy} from '../src/core/room-anatomy';
const muscleBytes=await readFile('public/anatomy/radregistry-source/muscles.glb');
const muscleGltf=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(muscleBytes.buffer.slice(muscleBytes.byteOffset,muscleBytes.byteOffset+muscleBytes.byteLength) as ArrayBuffer,'');
const musculoskeletal=await addElbowMuscles(elbow,muscleGltf);
if(new Set(musculoskeletal.triangles.filter(t=>t.tissue==='muscle').map(t=>t.bone)).size!==27)throw Error('Missing source muscle structures');
const musclePose={...elbowSettings,flexion:90},muscleImage=projectElbow(musculoskeletal,musclePose),boneImage=projectElbow(musculoskeletal,{...musclePose,showMuscles:false});
if(muscleImage.radiograph.every((v,i)=>v===boneImage.radiograph[i]))throw Error('Muscle geometry must contribute attenuation');
const roomMesh=elbowRoomAnatomy(musculoskeletal,musclePose),firstTriangle=musculoskeletal.triangles[0];
const firstPosition=elbowPhysicalPoint(musculoskeletal,musclePose,firstTriangle.points[0],firstTriangle.bone);
if(roomMesh.positions.length!==musculoskeletal.triangles.length*9||firstPosition.some((v,i)=>Math.abs(v-roomMesh.positions[i])>1e-4))throw Error('3D room and projection must use identical posed mesh coordinates');
const ctSurface=volumeRoomAnatomy(tissue,fixed);
if(!ctSurface.positions.length||ctSurface.positions.length!==ctSurface.colours.length||!ctSurface.positions.every(Number.isFinite))throw Error('3D CT anatomy must come from real attenuation samples');
console.log('Validated source muscle meshes, their attenuation, and physically shared 3D anatomy coordinates.');

import {poseElbow} from '../src/core/mesh-elbow';
const sharedPose=poseElbow(musculoskeletal,musclePose);
const sharedMesh=elbowRoomAnatomy(musculoskeletal,musclePose,sharedPose);
if(sharedMesh.positions!==sharedPose.positions||sharedMesh.colours!==sharedPose.colours)throw Error('Room and acquisition must consume identical immutable pose buffers');
const sharedImage=projectElbow(musculoskeletal,musclePose,sharedPose);
if(!sharedImage.radiograph.every((v,i)=>v===muscleImage.radiograph[i]))throw Error('Shared mesh acquisition must preserve projection');
const narrow=projectElbow(musculoskeletal,{...musclePose,field:{x:0,y:0,width:150,height:240}},sharedPose);
if(!narrow.surface.every((v,i)=>v===sharedImage.surface[i]))throw Error('Collimation must not change the positioning anatomy');
for(let y=0;y<240;y++)for(let x=150;x<300;x++)if(narrow.radiograph[(y*300+x)*4]!==8)throw Error('Collimation mismatch');
if(ctSurface.kind!=='triangles'||ctSurface.positions.length%9!==0)throw Error('CT room needs a solid exterior mesh');
console.log('Validated shared pose buffer identity, acquisition collimation and solid CT surfaces.');

import {positioningViewport} from '../src/core/detector-workspace';
import {sourceSide} from '../src/core/drr';
const chestPreset=RADIOGRAPHIC_POSITIONS.find(p=>p.id==='chest-pa-erect')!;
const ctxManifest=JSON.parse(await readFile('public/cases/regional/male/chest-context/manifest.json','utf8'));
const originalManifest=JSON.parse(await readFile('public/cases/regional/male/chest/manifest.json','utf8'));
const originalBounds=originalManifest.coverage.sourceBounds;
const expectedCentre=[(originalBounds.x0+originalBounds.x1)/2,(originalBounds.y0+originalBounds.y1)/2,(originalBounds.z0+originalBounds.z1)/2];
if(ctxManifest.dimensions[0]<=originalManifest.dimensions[0]||ctxManifest.dimensions[2]<=originalManifest.dimensions[2]||JSON.stringify(ctxManifest.coverage.targetCentreVoxel)!==JSON.stringify(expectedCentre))throw Error('Chest context must extend beyond original crop while preserving centring');
const chestOptions=workspaceProjection({...fixedInput,position:chestPreset,regionalGeometry:{...fixedInput.regionalGeometry,sourceBounds:ctxManifest.coverage.sourceBounds,targetCentreVoxel:ctxManifest.coverage.targetCentreVoxel}});
if(JSON.stringify(chestOptions.sourceCentreVoxel)!==JSON.stringify(expectedCentre))throw Error('Expanded chest source changed central ray');
const vp=positioningViewport(chestPreset,430),rect=vp.toViewport({x:0,y:0,width:100,height:100});
if(vp.scale<=1||Math.abs(rect.width*vp.scale-100)>1e-6||rect.y<=0||rect.y+rect.height>=100)throw Error('Physical receptor must remain inside contextual viewport');
const oriented={...tissue,source:{...tissue.source,manifest:{...tissue.source.manifest,coverage:ctxManifest.coverage}}};
if(sourceSide(oriented,'PA')!==-1||sourceSide(oriented,'AP')!==1)throw Error('Chest posterior source direction is reversed');
const overscan=projectVolume(tissue,{...fixed,surfacePreview:true,previewScale:1.65,previewOffsetYmm:80});
if(!overscan.surfaceDepth?.some(v=>v>=0))throw Error('Expanded positioning surface is blank');
console.log('Validated chest context extent, preserved centring, posterior ray direction and detector mapping.');

import {MESH_REGIONS,meshRegion,meshSlug} from '../src/core/mesh-regions';
import {decodeRegionalMesh,poseRegionalMesh} from '../src/core/regional-mesh';
for(const region of MESH_REGIONS){
 const bytes=await readFile('public/anatomy/regional/'+meshSlug(region)+'.bin');
 const model={...decodeRegionalMesh(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength) as ArrayBuffer),registration:JSON.parse(await readFile('public/anatomy/regional/'+meshSlug(region)+'.json','utf8'))};
 for(const p of RADIOGRAPHIC_POSITIONS.filter(p=>p.region===region)){
  const pose=poseRegionalMesh(model,region,p.projection,0,0,0),[w,h]=regionalDetectorCm(p).map(v=>v*10);
  const setting:ElbowSettings={view:'AP',flexion:0,rotation:0,patientX:0,patientY:0,kVp:p.exposure.kVp,mAs:p.exposure.mAs,tubeAngleDeg:p.tubeAngleDeg,field:{x:0,y:0,width:w,height:h}};
  const output=projectElbow({triangles:[],medial:[0,0,0],lateral:[1,0,0]},setting,pose,{width:w,height:h});
  if(!output.surface.some((v,i)=>i%4===3&&v===255)||!output.radiograph.some((v,i)=>i%4===0&&v>60))throw Error('Blank regional projection '+p.id);
  if(pose.layers!==model.layers)throw Error('Source layer registration lost '+p.id);
 }
 console.log('Validated source-derived regional skeletal projection coverage: '+region);
}

import {receptorPoint,renderRoomSurface} from '../src/core/room-surface-projection';
const surfaceGeometry={sidMm:1800,sourceDistanceMm:1660,detectorWidthMm:350,detectorHeightMm:430,tubeAngleDeg:0,beam:'horizontal' as const,field:{x:0,y:0,width:100,height:100}};
const p0=receptorPoint([20,30,0],surfaceGeometry);
if(p0[0]!==20||p0[1]!==30)throw Error('Receptor points must map identically to the focal view');
const p1=receptorPoint([20,30,140],surfaceGeometry);
if(Math.abs(p1[0]-20*1800/1660)>1e-6||Math.abs(p1[1]-30*1800/1660)>1e-6)throw Error('Surface perspective must match acquisition magnification');
const previewMesh=renderRoomSurface(ctSurface,surfaceGeometry,1.65,80);
if(previewMesh.visible<100||!previewMesh.data.some((v,i)=>i%4===3&&v===255))throw Error('Reconstructed surface must project nonblank through the same focal geometry');
console.log('Validated reconstructed surface and focal-spot receptor projection.');

const perspectiveNear=projectElbow(musculoskeletal,{...musclePose,sidCm:100},sharedPose);
const perspectiveFar=projectElbow(musculoskeletal,{...musclePose,sidCm:180},sharedPose);
if(perspectiveNear.surface.every((v,i)=>v===perspectiveFar.surface[i])||perspectiveNear.radiograph.every((v,i)=>v===perspectiveFar.radiograph[i]))throw Error('Mesh SID must affect both projected positioning and exposure');
console.log('Validated divergent mesh positioning/exposure changes with SID.');

import {regionalDisplayMesh,type RegionalRegistration} from '../src/core/regional-mesh';
for(const region of MESH_REGIONS){
 const bytes=await readFile('public/anatomy/regional/'+meshSlug(region)+'.bin');
 const m=decodeRegionalMesh(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength) as ArrayBuffer);
 const meta=JSON.parse(await readFile('public/anatomy/regional/'+meshSlug(region)+'.json','utf8')) as RegionalRegistration;
 if(m.structures<=m.boneCount||meta.muscles.length!==m.structures-m.boneCount)throw Error('Missing regional muscle material '+region);
 m.registration=meta;
 const p=RADIOGRAPHIC_POSITIONS.find(p=>p.region===region)!,pose=poseRegionalMesh(m,region,p.projection,0,0,0),bones=regionalDisplayMesh(pose,false);
 if(bones.positions.length>=pose.positions.length)throw Error('Bone-only display did not isolate material');
 const [w,h]=regionalDetectorCm(p).map(v=>v*10),options:ElbowSettings={view:'AP',flexion:0,rotation:0,patientX:0,patientY:0,kVp:p.exposure.kVp,mAs:p.exposure.mAs,sidCm:p.exposure.sidCm,field:{x:0,y:0,width:w,height:h}};
 const empty={triangles:[],medial:[0,0,0] as [number,number,number],lateral:[1,0,0] as [number,number,number]};
 const full=projectElbow(empty,options,pose,{width:w,height:h}),boneImage=projectElbow(empty,options,{...bones,layers:pose.layers.filter(l=>l<m.boneCount),boneOnly:true},{width:w,height:h});
 if(full.radiograph.every((v,i)=>v===boneImage.radiograph[i]))throw Error('Muscles did not contribute attenuation '+region);
 if(meta.hinge){const hng=meta.hinge,moved=poseRegionalMesh(m,region,p.projection,0,0,0,25,hng.distalLayers,hng.pivot,hng.axis,hng.distalDirection);const exposure=projectElbow(empty,options,moved,{width:w,height:h});if(full.radiograph.every((v,i)=>v===exposure.radiograph[i]))throw Error('Joint movement did not change exposure '+region);}
 console.log('Validated registered regional tissue and joint material: '+region+' ('+m.boneCount+' bone / '+(m.structures-m.boneCount)+' muscle meshes)');
}

const atlasRequired=['Shoulder','Humerus','Hip','Femur','Pelvis','Cervical spine','Thoracic spine','Lumbar spine'];
for(const region of atlasRequired)if(!MESH_REGIONS.includes(region as (typeof MESH_REGIONS)[number]))throw Error('Atlas routing missing '+region);
if(RADIOGRAPHIC_POSITIONS.some(p=>!meshRegion(p.region)&&p.region!=='Elbow'))throw Error('Unexpected CT-dependent skeletal examination');
console.log('Validated atlas-based routing for every radiography region; CT remains independent.');

import {atlasTorsoDisplay} from '../src/core/regional-mesh';
for(const region of ['Chest','Abdomen'] as const){
 const b=await readFile('public/anatomy/regional/'+meshSlug(region)+'.bin'),registration=JSON.parse(await readFile('public/anatomy/regional/'+meshSlug(region)+'.json','utf8')) as RegionalRegistration;
 const m={...decodeRegionalMesh(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength) as ArrayBuffer),registration};
 if(!registration.materials?.includes('envelope')||region==='Chest'&&registration.materials.filter(t=>t==='lung').length!==2)throw Error('Torso tissue registration incomplete');
 const posed=poseRegionalMesh(m,region,region==='Chest'?'PA erect':'AP supine',0,0,0),skin=atlasTorsoDisplay(posed,m.positions,registration,false,.35);
 for(const shift of [-80,80]){
  const translated=poseRegionalMesh(m,region,region==='Chest'?'PA erect':'AP supine',0,0,shift);
  const display=atlasTorsoDisplay(translated,m.positions,registration,false,.35);
  for(const [before,after] of [[skin.positions,display.positions],[skin.skin.positions,display.skin.positions]]){
   if(before.length!==after.length)throw Error(region+' translation changed visible triangle membership');
   for(let i=0;i<before.length;i++){
    const expected=before[i]+(i%3===1?shift:0);
    if(Math.abs(after[i]-expected)>.001)throw Error(region+' display vertex did not follow acquisition translation');
   }
  }
 }
 if(!skin.skin.positions.length||!skin.positions.length||!posed.materialWeights?.length)throw Error('Missing shared skin/organ geometry');
 const e=renderRoomSurface(skin,surfaceGeometry,1.65,80);
 if(e.visible<100)throw Error('Blank atlas torso view');
 const cfg:ElbowSettings={view:'AP',flexion:0,rotation:0,patientX:0,patientY:0,kVp:100,mAs:3,sidCm:180,field:{x:0,y:0,width:350,height:430}};
 const dummy={triangles:[],medial:[0,0,0] as [number,number,number],lateral:[1,0,0] as [number,number,number]};
 const full=projectElbow(dummy,cfg,posed,{width:350,height:430}),noEnvelope=projectElbow(dummy,cfg,{...posed,materialWeights:posed.materialWeights.map((v,i)=>registration.materials![i]==='envelope'?0:v)},{width:350,height:430});
 if(full.radiograph.every((v,i)=>v===noEnvelope.radiograph[i]))throw Error('Skin envelope must contribute to exposure');
 if(region==='Chest'){
  const noLungs=projectElbow(dummy,cfg,{...posed,materialWeights:posed.materialWeights.map((v,i)=>registration.materials![i]==='lung'?0:v)},{width:350,height:430});
  if(full.radiograph.every((v,i)=>v===noLungs.radiograph[i]))throw Error('Lung meshes must alter chest attenuation');
 }
 console.log('Validated atlas torso: '+region+' shared skin, organ and bone geometry and tissue contribution.');
}

import {processChestImage} from '../src/core/chest-image';
import {chordOverlap} from '../src/core/mesh-elbow';
if(chordOverlap(10,90,40,70)!==30||chordOverlap(10,20,30,40)!==0||chordOverlap(Infinity,-Infinity,20,50)!==0||chordOverlap(10,30,20,40)!==10)throw Error('Cardiac/lung chord overlap regression');
{
 const bytes=await readFile('public/anatomy/regional/chest.bin'),registration=JSON.parse(await readFile('public/anatomy/regional/chest.json','utf8')) as RegionalRegistration;
 const m={...decodeRegionalMesh(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength) as ArrayBuffer),registration};
 const pose=poseRegionalMesh(m,'Chest','PA erect',0,0,0),names=[...registration.bones,...registration.muscles];
 const cfg:ElbowSettings={view:'AP',flexion:0,rotation:0,patientX:0,patientY:0,kVp:120,mAs:3,sidCm:180,field:{x:0,y:0,width:350,height:430}};
 const dummy={triangles:[],medial:[0,0,0] as [number,number,number],lateral:[1,0,0] as [number,number,number]},detector={width:350,height:430};
 const full=projectElbow(dummy,cfg,pose,detector);
 const isolated=(keys:string[])=>projectElbow(dummy,cfg,{...pose,chestProcessing:false,materialWeights:names.map(n=>keys.includes(n)?1:0)},detector).lineIntegral;
 const lung=isolated(['lung_l','lung_r']),heart=isolated(['heart']),vessel=isolated(['pulmonary_vessels']),envelope=isolated(['skin']);
 const additive=projectElbow(dummy,cfg,{...pose,heartChordLayer:undefined},detector);
 let correctedOverlap=0;
 for(let i=0;i<lung.length;i++){
  const delta=full.lineIntegral[i]-additive.lineIntegral[i];
  if(delta<-.0001||((lung[i]===0||heart[i]===0)&&delta>.0001))throw Error('Cardiac substitution changed unrelated attenuation');
  if(delta>.01)correctedOverlap++;
 }
 if(correctedOverlap<100)throw Error('Registered cardiac/lung overlap must be materially corrected');
 console.log('Cardiac/lung overlap corrected on '+correctedOverlap+' detector pixels');
 const {mkdir,writeFile}=await import('node:fs/promises');await mkdir('browser-artifacts',{recursive:true});
 const pgm=(a:Uint8ClampedArray)=>Buffer.concat([Buffer.from('P5\n350 430\n255\n'),Buffer.from(a.filter((_,i)=>i%4===0))]);
 await writeFile('browser-artifacts/chest-processed-pa.pgm',pgm(full.radiograph));
 const baseline=projectElbow(dummy,cfg,{...pose,chestProcessing:false,materialWeights:registration.materials!.map(m=>m==='bone'?.78:m==='envelope'?.22:m==='lung'?-.16:m==='airway'?-.20:.025)},detector);
 await writeFile('browser-artifacts/chest-legacy-response-new-geometry.pgm',pgm(baseline.radiograph));
 const noVessels=projectElbow(dummy,cfg,{...pose,materialWeights:pose.materialWeights!.map((v,i)=>names[i]==='pulmonary_vessels'?0:v)},detector);
 let lungSum=0,lungN=0,heartSum=0,heartN=0,vesselSum=0,vesselN=0,clipped=0,bodyN=0,leftLungN=0,rightLungN=0,positiveVessels=0;
 for(let i=0;i<lung.length;i++){
  const g=full.radiograph[i*4];
  if(envelope[i]>.15){bodyN++;if(g>=244)clipped++;}
  if(lung[i]>.65&&heart[i]<.08){lungSum+=g;lungN++;if(i%350<175)leftLungN++;else rightLungN++;if(vessel[i]>.015){const diff=g-noVessels.radiograph[i*4];vesselSum+=diff;vesselN++;if(diff>0)positiveVessels++;}}
  if(heart[i]>.65){heartSum+=g;heartN++;}
 }
 console.log('Chest ROI counts lung '+lungN+', heart '+heartN+', vessel '+vesselN+'; max line integrals '+[lung,heart,vessel,envelope].map(a=>a.reduce((m,v)=>Math.max(m,v),0).toFixed(3)).join(', '));
 console.log('Bilateral lung core coverage '+leftLungN+' / '+rightLungN+'; positive vessel pixels '+positiveVessels+' / '+vesselN);
 if(lungN<10000||leftLungN<3500||rightLungN<3500||heartN<2500||vesselN<100)throw Error('Atlas must contain measurable lung, heart and intrapulmonary vessel projections');
 const lungMean=lungSum/lungN,heartMean=heartSum/heartN,vesselBoost=vesselSum/vesselN;
 console.log('Chest ROI: lung '+lungMean.toFixed(1)+', heart '+heartMean.toFixed(1)+', source vessel contrast '+vesselBoost.toFixed(2)+' ('+vesselN+' pixels), clipping '+(100*clipped/bodyN).toFixed(2)+'%');
 if(heartMean-lungMean<30||vesselBoost<1||positiveVessels/vesselN<.65||clipped/bodyN>.02)throw Error('Insufficient chest tissue separation or excessive clipping');
 const narrow=projectElbow(dummy,{...cfg,field:{x:0,y:0,width:175,height:430}},pose,detector);
 const adjusted=processChestImage(narrow.lineIntegral,narrow.fieldMask,350,430,{brightness:20,contrast:1.3,detail:1.4});
 for(let y=0;y<430;y++)for(let x=175;x<350;x++)if(adjusted[(y*350+x)*4]!==8)throw Error('Chest postprocessing leaks beyond collimation');
 if(adjusted.every((v,i)=>v===narrow.radiograph[i]))throw Error('Chest controls must alter exposed image');
 console.log('Validated geometry-derived lung markings, heart/lung separation, clipping and chest postprocessing.');
}
