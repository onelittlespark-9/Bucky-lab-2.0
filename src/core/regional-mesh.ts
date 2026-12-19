import {fitFemurSkin} from './femur-fitted-skin';
import type {RoomAnatomy} from './room-anatomy';
import {roomSurfaceNormals} from './room-surface-normals';
import {FACIAL_RECEPTOR_CLEARANCE_MM,measureFacialContact} from './facial-contact';
import {posedFacialGuide} from './facial-guidance';
import {classifyRegionalMaterial} from './regional-materials';
import {meshSlug,type MeshRegion} from './mesh-regions';
import {buildSoftTissueEnvelope} from './soft-tissue-envelope';
import {addChestVessels} from './chest-vessels';
import type {PosedElbow} from './mesh-elbow';
import {loadAbdomenDensity,type AbdomenDensity} from './abdomen-density';
import {registeredDensityRegion} from './registered-density-regions';
export type RegionalRegistration={region:MeshRegion;bones:string[];muscles:string[];connective?:string[];materials?:('bone'|'envelope'|'lung'|'airway'|'soft')[];displayY?:[number,number];source?:string;licence?:string;referenceSex?:string;sourceKind?:string;hipMidlineX?:number;footAnkleZ?:number;footLegacyGridMin?:number[];poseReview?:LateralPoseReview;hinge?:{pivot:[number,number,number];axis:[number,number,number];distalLayers:number[];distalDirection:[number,number,number]}};
export type LateralPoseReview={schema:1;angleDegrees:0|165;releaseEligible:false;referencePackSha256:string;crossings:0;signedVolumeErrorPercent:number;geometryGate:true};
export type RegionalMesh={positions:Float32Array;layers:Uint16Array;structures:number;boneCount:number;registration?:RegionalRegistration;abdomenDensity?:AbdomenDensity;densityRoomSkin?:Float32Array;densityPositioningSkin?:Float32Array;densityRoomContext?:Float32Array};
export function decodeRegionalMesh(buffer:ArrayBuffer):RegionalMesh{
 const v=new DataView(buffer);if(v.byteLength<16||v.getUint32(0,true)!==0x32474d52)throw Error('Missing regional anatomy binary');
 const count=v.getUint32(4,true),structures=v.getUint32(8,true),boneCount=v.getUint32(12,true);
 if(!count||structures<2||structures>256||boneCount<2||boneCount>structures||v.byteLength!==16+count*40)throw Error('Regional anatomy file invalid');
 const positions=new Float32Array(count*9),layers=new Uint16Array(count);
 for(let i=0;i<count;i++){const o=16+i*40,layer=v.getUint32(o,true);if(layer>=structures)throw Error('Invalid structure index');layers[i]=layer;for(let j=0;j<9;j++)positions[i*9+j]=v.getFloat32(o+4+j*4,true);}
 if(!positions.every(Number.isFinite)||new Set(layers).size!==structures)throw Error('Incomplete anatomical geometry');
 return {positions,layers,structures,boneCount};
}
export async function loadRegionalMesh(region:MeshRegion,projection=''){if(registeredDensityRegion(region,projection))return loadAbdomenDensity(region);const r=await fetch('/anatomy/regional/'+meshSlug(region)+'.bin',{cache:'no-cache',signal:AbortSignal.timeout(30000)});if(!r.ok||r.headers.get('content-type')?.includes('text/html'))throw Error('Regional anatomy asset unavailable');const mesh=decodeRegionalMesh(await r.arrayBuffer());const meta=await fetch('/anatomy/regional/'+meshSlug(region)+'.json',{cache:'no-cache',signal:AbortSignal.timeout(30000)});if(!meta.ok||meta.headers.get('content-type')?.includes('text/html'))throw Error('Regional registration metadata unavailable');const registration=await meta.json();if(registration.region!==region||!Array.isArray(registration.bones)||registration.bones.length!==mesh.boneCount||!Array.isArray(registration.muscles)||registration.muscles.length!==mesh.structures-mesh.boneCount)throw Error('Regional registration metadata mismatch');if(region==='Chest'&&(!Array.isArray(registration.materials)||registration.materials.length!==mesh.structures||registration.materials.filter((v:string)=>v==='envelope').length!==1||registration.materials.some((v:string)=>!['bone','envelope','lung','airway','soft'].includes(v))))throw Error('Torso material registration missing or invalid');const registered={...mesh,registration:registration as RegionalRegistration};return region==='Chest'?addChestVessels(registered):withRegionalEnvelope(registered);}
export type ApHipSide='Left'|'Right';
/** The atlas's first modelling frame is the left hip. Its stored sagittal
 * midline locates the equivalent right field without reflecting the anatomy. */
export function hasRightApHip(mesh:RegionalMesh){
 const reg=mesh.registration;
 return reg?.region==='Hip'&&typeof reg.hipMidlineX==='number'&&Number.isFinite(reg.hipMidlineX)&&reg.hipMidlineX<0
  &&['ta2-1360.l','ta2-1360.r','ta2-1307.l','ta2-1307.r'].every(n=>reg.bones.includes(n));
}
export function poseRegionalMesh(mesh:RegionalMesh,region:MeshRegion,projection:string,rotation:number,x:number,y:number,flexion=0,distalLayers:readonly number[]=[],joint:[number,number,number]=[0,0,0],axis:[number,number,number]=[1,0,0],direction:[number,number,number]=[0,-1,0],headExtension=0,facialSupport?:{widthMm:number;heightMm:number;clearanceMm?:number},apHipSide:ApHipSide='Left'):PosedElbow{
 const torso=region==='Chest'||region==='Abdomen';
 const rightHip=region==='Hip'&&/^AP\b/i.test(projection)&&apHipSide==='Right';
 if(rightHip&&!hasRightApHip(mesh))throw Error('Right AP hip requires the registered bilateral model');
 const hipShift=rightHip?-2*mesh.registration!.hipMidlineX!:0;

 const lateral=/lateral/i.test(projection),oblique=/oblique/i.test(projection),mortise=/mortise/i.test(projection);
 const facingDetector=((torso||!!mesh.abdomenDensity)&&/^PA\b/i.test(projection))||(region==='Facial bones'&&/^Occipito/i.test(projection));
 const a=(rotation+(lateral?(region==='Chest'?-90:90):facingDetector?180:oblique?45:mortise?15:0))*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
 // Only the facial source is qualified for rigid head pitch here. Do
 // not tilt the skin preview of a density-derived source independently
 // of its attenuation coordinates.
 const pitch=region==='Facial bones'?Math.max(-20,Math.min(65,headExtension))*Math.PI/180:0;
 const cp=Math.cos(pitch),sp=Math.sin(pitch);
 const distal=new Set(distalLayers),norm=Math.hypot(...axis)||1,ax=axis[0]/norm,ay=axis[1]/norm,az=axis[2]/norm;
 const positions=new Float32Array(mesh.positions.length),colours=new Float32Array(positions.length);
 const palette=Array.from({length:mesh.structures},(_,layer)=>{const material=mesh.registration?.materials?.[layer];return material==='envelope'?[.85,.66,.53]:material==='lung'?[.69,.56,.54]:mesh.registration?.connective?.includes(mesh.registration.muscles[layer-mesh.boneCount])?[.88,.84,.72]:layer<mesh.boneCount?[.91,.83,.68]:[.72,.38,.30]});
 let minZ=Infinity,contactZ=Infinity;for(let i=0;i<positions.length;i+=3){let px=mesh.positions[i],py=mesh.positions[i+1],pz=mesh.positions[i+2];const layer=mesh.layers[Math.floor(i/9)];if(!mesh.abdomenDensity&&flexion&&(distal.has(layer)||layer>=mesh.boneCount)){const u=px-joint[0],v=py-joint[1],w=pz-joint[2],d=ax*u+ay*v+az*w;const t=distal.has(layer)?1:Math.max(0,Math.min(1,.5+(u*direction[0]+v*direction[1]+w*direction[2])/80));const angle=flexion*Math.PI/180*t*t*(3-2*t),co=Math.cos(angle),si=Math.sin(angle);px=joint[0]+u*co+(ay*w-az*v)*si+ax*d*(1-co);py=joint[1]+v*co+(az*u-ax*w)*si+ay*d*(1-co);pz=joint[2]+w*co+(ax*v-ay*u)*si+az*d*(1-co);}if(pitch){const raised=py*cp+pz*sp;pz=-py*sp+pz*cp;py=raised;}if(hipShift)px+=hipShift;const receptorX=px*c-pz*s;positions[i]=receptorX+x;positions[i+1]=py+y;positions[i+2]=px*s+pz*c;minZ=Math.min(minZ,positions[i+2]);if(Math.abs(region==='Chest'&&lateral?receptorX:px)<100&&Math.abs(py)<110)contactZ=Math.min(contactZ,positions[i+2]);const colour=palette[layer];colours[i]=colour[0];colours[i+1]=colour[1];colours[i+2]=colour[2];}
 // Position the selected rigid regional anatomy above the receptor without changing shape.
 // For lateral chest, support must be measured in the detector plane, not
 // along the neutral model's left/right axis, which excluded both flanks.
 const localSupport=8-(Number.isFinite(contactZ)?contactZ:minZ);
 // The long lower leg and thigh extend past the central contact band.
 // Keep their whole shared surfaces in front of the detector, even lateral.
 const requestedClearance=facialSupport?.clearanceMm;
 // A conservative whole-head plane: never push a triangle behind the
 // detector to make a nose/chin patch appear to touch. One rigid offset
 // is applied before generating either visible or acquisition geometry.
 const movedFace=region==='Facial bones'&&requestedClearance!==undefined&&Number.isFinite(requestedClearance);
 const depthOffset=movedFace?Math.max(FACIAL_RECEPTOR_CLEARANCE_MM,Math.min(40,requestedClearance))-minZ:
  (rightHip||region==='Tibia/fibula'||region==='Femur')?Math.max(localSupport,.25-minZ):localSupport;
 for(let i=2;i<positions.length;i+=3)positions[i]+=depthOffset;
 // This display shell is in the original source frame; apply the same rigid
 // transform including contact derived from the unmodified footprint above.
 function poseOpticalSkin(skin?:Float32Array){
  if(!skin)return undefined;
  const out=new Float32Array(skin.length);
  for(let i=0;i<out.length;i+=3){
   const px=skin[i],py=skin[i+1],pz=skin[i+2];
   out[i]=px*c-pz*s+x;out[i+1]=py+y;out[i+2]=px*s+pz*c+depthOffset;
  }
  return out;
 }
 const densityRoomSkin=poseOpticalSkin(mesh.densityRoomSkin),densityRoomContext=poseOpticalSkin(mesh.densityRoomContext),densityPositioningSkin=poseOpticalSkin(mesh.densityPositioningSkin);
 const connectiveSet=new Set(mesh.registration?.connective??[]);
 const tissueNames=mesh.registration?[...mesh.registration.bones,...mesh.registration.muscles]:[];
 // Chest coefficients are relative to the soft-tissue envelope: aerated lung
 // replaces most soft-tissue attenuation, while cardiac blood/muscle adds
 // attenuation above that baseline. These are educational, not calibrated HU.
 const materialWeights=mesh.registration?.materials?.map((m,i)=>region==='Chest'?(m==='bone'?.42:m==='envelope'?.42:m==='lung'?-.38:m==='airway'?-.065:tissueNames[i]==='pulmonary_vessels'?.32:tissueNames[i]==='heart'?.18:tissueNames[i]==='diaphragm'?.10:tissueNames[i]==='aorta'?.075:.025):(m==='bone'?.78:m==='envelope'?.22:m==='lung'?-.16:m==='airway'?-.20:.025));
 const shoulderJoint=region==='Shoulder'&&/^AP\b/i.test(projection)?
  surfaceCentre(positions,mesh.layers,tissueNames.indexOf('ta2-x-articular-capsule-of-glenohumeral-joint.l')):undefined;
 const facialGuide=region==='Facial bones'&&mesh.registration?posedFacialGuide(mesh.positions,mesh.layers,mesh.registration.bones,positions):undefined;
 const skinLayer=mesh.registration?.materials?.indexOf('envelope')??-1;
 const facialContact=facialGuide&&facialSupport&&skinLayer>=0?measureFacialContact(mesh.positions,mesh.layers,skinLayer,positions,facialSupport.widthMm,facialSupport.heightMm):undefined;
 const regionalMaterials=tissueNames.map((name,i)=>classifyRegionalMaterial(name,mesh.registration?.materials?.[i],i<mesh.boneCount,connectiveSet.has(name)));
 return {shoulderJoint,facialGuide,facialContact,densityRoomSkin,densityRoomContext,densityPositioningSkin,abdomenPose:mesh.abdomenDensity?{density:mesh.abdomenDensity,cos:c,sin:s,x,y,z:depthOffset}:undefined,regionalMaterials,intervalLayers:region==='Abdomen'?tissueNames.map((n,i)=>/^(colon|small_intestine|stomach)$/.test(n)||regionalMaterials[i]==='gas'):undefined,radiographRegion:region,positions,colours,layers:mesh.layers,boneCount:mesh.boneCount,forearmBoneNames:region==='Forearm'?mesh.registration?.bones:undefined,footBoneNames:region==='Foot'?mesh.registration?.bones:undefined,materialWeights,connectiveLayers:tissueNames.flatMap((n,i)=>connectiveSet.has(n)?[i]:[]),regionalEnvelopeLayer:region!=='Chest'&&mesh.registration?.materials?.includes('envelope')?mesh.registration.materials.indexOf('envelope'):undefined,regionalBackgroundSoftFraction:region==='Abdomen'?.8:0,chestLayerNames:region==='Chest'?tissueNames:undefined,chestProcessing:region==='Chest',chestView:region==='Chest'&&lateral?'lateral':undefined,chestAirwayDepth:region==='Chest'&&mesh.registration?.sourceKind==='radregistry-credited-candidate'&&/^(AP|PA)\b/i.test(projection),chordLayers:region==='Chest'?tissueNames.map(n=>['skin','lung_l','lung_r','heart'].includes(n)):region==='Abdomen'?regionalMaterials.map(m=>m==='envelope'||m==='gas'||m==='organ'||m==='lung'||m==='fat'):undefined,lungChordLayers:region==='Chest'?tissueNames.flatMap((n,i)=>n==='lung_l'||n==='lung_r'?[i]:[]):undefined,heartChordLayer:region==='Chest'&&tissueNames.includes('heart')?tissueNames.indexOf('heart'):undefined};
}

/** Area-weighted surface centroid. The capsule supplies a model joint
 * neighbourhood, not a palpated coracoid or a clinically fitted socket. */
function surfaceCentre(p:Float32Array,layers:Uint16Array,layer:number):[number,number,number]|undefined{
 if(layer<0)return;
 let x=0,y=0,z=0,total=0;
 for(let i=0;i<layers.length;i++)if(layers[i]===layer){
  const j=i*9,a=p[j],b=p[j+1],c=p[j+2],d=p[j+3],e=p[j+4],f=p[j+5],g=p[j+6],h=p[j+7],k=p[j+8];
  const w=Math.hypot((e-b)*(k-c)-(f-c)*(h-b),(f-c)*(g-a)-(d-a)*(k-c),(d-a)*(h-b)-(e-b)*(g-a));
  x+=w*(a+d+g)/3;y+=w*(b+e+h)/3;z+=w*(c+f+k)/3;total+=w;
 }
 if(total>0&&[x,y,z,total].every(Number.isFinite))return [x/total,y/total,z/total];
}
/** Copy only selected triangles into exact-size typed buffers. Avoid retaining
 * enormous boxed-number arrays on mobile; the acquisition pose is unchanged. */
function displaySubset(pose:PosedElbow,classification:Uint8Array,kind:number){
 let count=0;for(const c of classification)if(c===kind)count++;
 const positions=new Float32Array(count*9),colours=new Float32Array(count*9);
 let cursor=0;
 for(let i=0;i<classification.length;i++)if(classification[i]===kind){
  const start=i*9;for(let j=0;j<9;j++){positions[cursor+j]=pose.positions[start+j];colours[cursor+j]=pose.colours[start+j];}cursor+=9;
 }
 return {positions,colours};
}
/** Display selection never changes the exposure's posed buffer or material labels. */
export function regionalDisplayMesh(pose:PosedElbow,showMuscles:boolean){
 if(showMuscles)return {positions:pose.positions,colours:pose.colours,kind:'triangles' as const};
 const selected=Uint8Array.from(pose.layers,l=>l<(pose.boneCount??3)?1:0);
 return {...displaySubset(pose,selected,1),kind:'triangles' as const};
}
/** The default frontal chest pack already has the full registered exterior.
 * Select those exact posed triangles for the room, including outside the ROI. */
export function fullFrontalChestExterior(pose:PosedElbow,registration:RegionalRegistration,projection:string,opacity:number,detail?:RoomAnatomy){
 if(registration.region!=='Chest'||registration.sourceKind!=='radregistry-credited-candidate'||opacity<=0||(opacity<1&&!detail)||!/^(AP|PA)\b/i.test(projection))return null;
 const layer=registration.materials?.indexOf('envelope')??-1;
 if(layer<0)return null;
 return {positions:opacity<1&&detail?detail.positions:new Float32Array(0),colours:opacity<1&&detail?detail.colours:new Float32Array(0),kind:'triangles' as const,
  skin:{...displaySubset(pose,Uint8Array.from(pose.layers,l=>l===layer?1:0),1),opacity}};
}

const hipRestSkin=new WeakMap<RegionalMesh,Float32Array>();
/** AP Hip's uncropped skin moves rigidly. Patient translation, the right
 * start offset and table seating do not change surface directions. */
export function rigidApHipNormals(mesh:RegionalMesh,rotation:number){
 const r=mesh.registration;
 if(r?.region!=='Hip'||r.displayY||r.hinge||mesh.abdomenDensity)return undefined;
 const layer=r.materials?.indexOf('envelope')??-1;
 if(layer<0)return undefined;
 let skin=hipRestSkin.get(mesh);
 if(!skin){
  const first=mesh.layers.indexOf(layer);
  if(first<0||mesh.layers.subarray(first).some(l=>l!==layer))return undefined;
  skin=mesh.positions.subarray(first*9);hipRestSkin.set(mesh,skin);
 }
 const rest=roomSurfaceNormals(skin);
 if(!rotation)return rest;
 const angle=rotation*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle),out=new Float32Array(rest.length);
 for(let i=0;i<out.length;i+=3){
  out[i]=rest[i]*c-rest[i+2]*s;out[i+1]=rest[i+1];out[i+2]=rest[i]*s+rest[i+2]*c;
 }
 return out;
}

/** Cut only the display camera's context; keep all closed source surfaces in attenuation. */
export function atlasTorsoDisplay(pose:PosedElbow,registration:RegionalRegistration,showMuscles:boolean,opacity:number,showSuperiorContext=false,tubeEye=false,bonesOnly=false,opticalNormals?:Float32Array){
 // The density shell is already a full regional crop. Do not reclip it
 // at a fixed world height as the user translates the patient.
 if(pose.densityRoomSkin){
  const skin=showSuperiorContext&&opacity>0&&pose.densityRoomContext?pose.densityRoomContext:(tubeEye?pose.densityPositioningSkin:undefined)??pose.densityRoomSkin,colours=new Float32Array(skin.length);
  for(let i=0;i<colours.length;i+=3){colours[i]=.85;colours[i+1]=.66;colours[i+2]=.53;}
  const detail=opacity<1?displaySubset(pose,Uint8Array.from(pose.layers,l=>l===0?1:0),1):{positions:new Float32Array(0),colours:new Float32Array(0)};
  return {...detail,kind:'triangles' as const,skin:{positions:skin,colours,opacity}};
 }
 const limit=registration.displayY??[-Infinity,Infinity],upper=showSuperiorContext?Infinity:limit[1],names=[...registration.bones,...registration.muscles];
 // Only the exterior is visible in opaque mode. Some native connective tips
 // sit outside the inferred regional skin; keep their actual
 // attenuation and make them visible only in the internal anatomy view.
 const opaqueExterior=opacity===1&&['Shoulder','Humerus','Hand','Wrist','Femur','Facial bones'].includes(registration.region);
 const layerKinds=names.map((name,l)=>registration.materials?.[l]==='envelope'?2:opaqueExterior?0:bonesOnly?Number(l<(pose.boneCount??3)):!showMuscles&&(registration.region==='Chest'||registration.region==='Abdomen'?/muscles|intercostals|deltoid/.test(name):l>=(pose.boneCount??3))?0:1);
 const selected=new Uint8Array(pose.layers.length);
 for(let i=0;i<selected.length;i++){const o=i*9,y=(pose.positions[o+1]+pose.positions[o+4]+pose.positions[o+7])/3;if(y>=limit[0]&&y<=upper)selected[i]=layerKinds[pose.layers[i]];}
 return {...displaySubset(pose,selected,1),kind:'triangles' as const,skin:{...displaySubset(pose,selected,2),opacity,opticalNormals}};
}

export function withRegionalEnvelope(mesh:RegionalMesh,femurSurface:'fitted'|'unfitted'='fitted'):RegionalMesh{
 const reg=mesh.registration;if(!reg||reg.materials?.includes('envelope'))return mesh;
 const face=reg.region==='Facial bones';
 const upperArm=reg.region==='Humerus'||reg.region==='Shoulder';
 // Connective structures still contribute to attenuation. In the upper
 // arm, hand and femur, they can seed unfounded skin patches or join several
 // digits when a grouped capsule spans a grid scanline.
 // Packed ligaments are trailing layers; enforce this contract.
 const firstConnective=reg.connective?.length?reg.muscles.length-reg.connective.length+mesh.boneCount:mesh.structures;
 const fineHandFrame=reg.region==='Hand'||reg.region==='Wrist';
 // Only these two Hand labels are known to group spatially separate
 // distal/middle digit runs. Fill each crossing interval independently.
 const splitSeedLayers=reg.region==='Hand'
  ?new Set(reg.muscles.flatMap((name,i)=>name==='ta2-2491.l'||name==='ta2-2487.l'?[mesh.boneCount+i]:[]))
  :undefined;
 const femur=reg.region==='Femur';
 const firstLigamentTriangle=(upperArm||fineHandFrame||femur||face)&&firstConnective<mesh.structures?mesh.layers.findIndex(l=>l>=firstConnective):-1;
 if(firstLigamentTriangle!==-1&&mesh.layers.subarray(firstLigamentTriangle).some(l=>l<firstConnective))throw Error('Unordered regional connective geometry');
 const seedPositions=firstLigamentTriangle<0?mesh.positions:mesh.positions.subarray(0,firstLigamentTriangle*9);
 const seedLayers=firstLigamentTriangle<0?mesh.layers:mesh.layers.subarray(0,firstLigamentTriangle);
 // Knee, long lower-leg, foot, hand, wrist, forearm, femur and face use interpolated skin seeded from
 // their own registered geometry. The skin also contributes to attenuation.
 const options=face?{facialBoneLayers:mesh.boneCount}:reg.region==='Hip'&&Number.isFinite(reg.hipMidlineX)?{hipMidlineX:reg.hipMidlineX}:upperArm?{upperArmBoneLayers:mesh.boneCount}:reg.region==='Knee'||reg.region==='Tibia/fibula'||reg.region==='Foot'||reg.region==='Forearm'||fineHandFrame||femur?{interpolatedLimbBoneLayers:mesh.boneCount,fineHandFrame,splitSeedLayers,footAnkleZ:reg.region==='Foot'?reg.footAnkleZ:undefined,gridAnchorMin:reg.region==='Foot'?reg.footLegacyGridMin:undefined}:undefined;
 const envelope=buildSoftTissueEnvelope(seedPositions,seedLayers,face?4:fineHandFrame?1.5:reg.region==='Foot'?3:6,
   reg.region==='Ankle'?reg.hinge?.pivot:undefined,options);
 const skin=femur&&femurSurface==='fitted'?fitFemurSkin(envelope):envelope;
 const positions=new Float32Array(mesh.positions.length+skin.length);positions.set(mesh.positions);positions.set(skin,mesh.positions.length);
 const layers=new Uint16Array(mesh.layers.length+skin.length/9);layers.set(mesh.layers);layers.fill(mesh.structures,mesh.layers.length);
 return {...mesh,positions,layers,structures:mesh.structures+1,registration:{...reg,muscles:[...reg.muscles,'synthetic_soft_tissue_envelope'],materials:[...Array.from({length:mesh.structures},(_,i)=>i<mesh.boneCount?'bone' as const:'soft' as const),'envelope']}};
}

/** Explicitly opt in to a single-source scan candidate; no silent atlas fallback. */
export async function loadRegisteredChestCandidate(binary:File,metadata:File,reviewProjection?:string):Promise<RegionalMesh>{
 if(binary.size>40*1024*1024||metadata.size>1024*1024)throw Error('Candidate exceeds review asset limits');
 const buffer=await binary.arrayBuffer(),meta=JSON.parse(await metadata.text()) as RegionalRegistration&{binarySha256?:string;sourceDOI?:string;registrationStatus?:string};
 const scan=meta.sourceKind==='registered-ct-candidate'&&meta.licence==='CC BY 4.0'&&meta.sourceDOI==='10.5281/zenodo.10047292';
 const atlas=meta.sourceKind==='radregistry-credited-candidate'&&meta.licence==='CC BY-SA 4.0; BodyParts3D CC BY-SA 2.1 Japan';
 const review=meta.poseReview;
 const lateral=reviewProjection==='chest-lateral-erect'&&meta.sourceKind==='lateral-pose-review'&&
  meta.licence==='CC BY-SA 4.0; BodyParts3D CC BY-SA 2.1 Japan'&&review?.schema===1&&
  (review.angleDegrees===0||review.angleDegrees===165)&&review.releaseEligible===false&&
  /^[a-f0-9]{64}$/.test(review.referencePackSha256)&&review.crossings===0&&review.geometryGate===true&&
  Number.isFinite(review.signedVolumeErrorPercent)&&Math.abs(review.signedVolumeErrorPercent)<=2;
 if(meta.region!=='Chest'||(!scan&&!atlas&&!lateral))throw Error('Unsupported candidate provenance');
 if(!lateral&&review!==undefined)throw Error('Unexpected lateral pose review metadata');
 if(!Array.isArray(meta.bones)||!Array.isArray(meta.muscles)||!Array.isArray(meta.materials)||
   [...meta.bones,...meta.muscles].some(n=>typeof n!=='string')||
   meta.materials.some(m=>!['bone','envelope','lung','airway','soft'].includes(m)))throw Error('Invalid candidate layer metadata');
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer)),v=>v.toString(16).padStart(2,'0')).join('');
 if(digest!==meta.binarySha256)throw Error('Candidate geometry and metadata hash mismatch');
 const mesh=decodeRegionalMesh(buffer),names=[...meta.bones,...meta.muscles];
 if(meta.bones.length!==mesh.boneCount||names.length!==mesh.structures||new Set(names).size!==names.length||meta.materials?.length!==mesh.structures||!['skin','lung_l','lung_r','heart'].every(n=>names.includes(n))||meta.materials[names.indexOf('skin')]!=='envelope'||!['lung_l','lung_r'].every(n=>meta.materials![names.indexOf(n)]==='lung'))throw Error('Incomplete candidate structure registration');
 return {...mesh,registration:meta};
}

/** Fetch an opaque mesh asset, not a .gz HTTP representation or a CT volume. */
export type ChestAnatomySource='atlas'|'scan'|'radregistry';
export function defaultChestSource(projection:string):ChestAnatomySource {
 // Matched AP and PA exposures favour the registered pulmonary and cardiac
 // geometry. Lateral retains its atlas until its source pose is improved.
 return /^(AP|PA)\b/i.test(projection)?'radregistry':'atlas';
}
export function loadChestSource(projection:string,source=defaultChestSource(projection)){
 return source==='atlas'?loadRegionalMesh('Chest',projection):loadHostedChestCandidate(source);
}

export async function loadHostedChestCandidate(source:'scan'|'radregistry'='scan'):Promise<RegionalMesh>{
 const root=source==='radregistry'?'/anatomy/radregistry-chest/':'/anatomy/registered-chest/';
 const [mesh,metadata]=await Promise.all([fetch(root+'chest.meshpack.bin',{cache:'no-cache',signal:AbortSignal.timeout(45000)}),fetch(root+'chest.json',{cache:'no-cache',signal:AbortSignal.timeout(45000)})]);
 if(!mesh.ok||!metadata.ok)throw Error('Review assets HTTP '+mesh.status+' / '+metadata.status);
 if(mesh.headers.get('content-type')?.includes('text/html')||metadata.headers.get('content-type')?.includes('text/html'))throw Error('Review asset returned an HTML page instead of geometry');
 const text=await metadata.text();if(text.length>1024*1024)throw Error('Review metadata too large');
 const meta=JSON.parse(text) as {transportEncoding?:string;transportBytes?:number;transportSha256?:string};
 const packed=await mesh.arrayBuffer(),magic=new Uint8Array(packed,0,Math.min(4,packed.byteLength));
 if(packed.byteLength>25*1024*1024||meta.transportEncoding!=='gzip'||packed.byteLength!==meta.transportBytes||magic[0]!==31||magic[1]!==139)throw Error('Review transport size or gzip signature mismatch');
 if(!globalThis.crypto?.subtle)throw Error('Secure browser context required to verify anatomy');
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',packed)),v=>v.toString(16).padStart(2,'0')).join('');
 if(digest!==meta.transportSha256)throw Error('Compressed review geometry hash mismatch');
 const reader=new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip')).getReader(),chunks:Uint8Array<ArrayBuffer>[]=[];let length=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>40*1024*1024)throw Error('Decompressed chest exceeds review limit');chunks.push(new Uint8Array(value));}}finally{await reader.cancel().catch(()=>{});}
 const loaded=await loadRegisteredChestCandidate(new File(chunks,'chest.bin'),new File([text],'chest.json'));
 if(loaded.registration?.sourceKind!==(source==='radregistry'?'radregistry-credited-candidate':'registered-ct-candidate'))throw Error('Hosted anatomy source does not match selection');
 return loaded;
}
