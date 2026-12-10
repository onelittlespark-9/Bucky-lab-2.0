import {regionalDetectorCm} from './detector-workspace';
import {type ElbowField,type ElbowModel,projectElbow} from './mesh-elbow';
import type {MeshRegion} from './mesh-regions';
import {RADIOGRAPHIC_POSITIONS} from './radiographic-positions';
import {poseRegionalMesh,type RegionalMesh} from './regional-mesh';

export type Adjustment={rotation:number;across:number;axial:number;angle:number};
export const NEUTRAL_FIX:Adjustment={rotation:0,across:0,axial:0,angle:0};
type Key=keyof Adjustment;
type Case={id:string;exam:string;name:string;problem:string;watch:string;steps:string;control:Key;fault:Partial<Adjustment>;reference?:Partial<Adjustment>;source:string};
const knee='https://pmc.ncbi.nlm.nih.gov/articles/PMC8501547/';
const wrist='https://pmc.ncbi.nlm.nih.gov/articles/PMC8017069/';
const ankle='https://pmc.ncbi.nlm.nih.gov/articles/PMC3478506/';
export const POSITION_FIX_CASES:readonly Case[]=[
 {id:'knee-rotation',exam:'knee-lateral',name:'Lateral knee: separated condyles',problem:'The rear outlines of the femoral condyles are separated side to side.',watch:'Compare the posterior outlines at the bottom of the femur. Follow both contours, not just the edge of the patella.',steps:'Rotate the whole limb in small steps until the rear outlines overlap more closely. If a trial rotation separates them further, reverse it. Do not use an up/down tube angle to conceal a sideways split.',control:'rotation',fault:{rotation:16},reference:{angle:-5},source:knee},
 {id:'knee-angle',exam:'knee-lateral',name:'Lateral knee: condyles at different heights',problem:'One condylar outline sits higher than the other after the knee is close to side-on.',watch:'Check the inferior contours of both femoral condyles. The starting error in this exercise is tube angulation, not a different flexion angle.',steps:'Keep the limb rotation still. Adjust cranial or caudal tube angle in small steps and compare where the lower outlines fall. In practice also check limb support; a height difference alone does not prove the tube was angled incorrectly.',control:'angle',fault:{angle:-16},reference:{angle:-5},source:knee},
 {id:'wrist-rotation',exam:'wrist-lateral',name:'Lateral wrist: forearm rotated',problem:'The distal radius and ulna do not have the expected lateral relationship.',watch:'Look at the distal radius and ulna and compare the pisiform with the scaphoid and capitate. Do not decide from only one outline.',steps:'Rotate the forearm and hand together in small steps. Avoid twisting just the hand at the wrist. Compare the carpal and distal forearm relationships with the worked image.',control:'rotation',fault:{rotation:-19},source:wrist},
 {id:'wrist-centring',exam:'wrist-lateral',name:'Lateral wrist: joint too close to field edge',problem:'The wrist is near the edge even though the image is approximately side-on.',watch:'Locate the distal radius, carpus and base of the metacarpals before deciding which way to move.',steps:'Move the entire wrist and forearm together towards the field centre. Do not change their rotation to solve a centring problem. Recheck that the required distal forearm and carpal anatomy are included.',control:'axial',fault:{axial:63},source:wrist},
 {id:'ankle-rotation',exam:'ankle-mortise',name:'Ankle mortise: joint space obscured',problem:'The starting view is closer to AP than the target mortise, with more lateral overlap.',watch:'Compare the tibiotalar and lateral joint spaces and the overlap of the distal tibia and fibula.',steps:'Rotate the whole lower limb medially towards a mortise view rather than twisting just the foot. Compare small adjustments: the aim is to see the joint space, not to force a universal angle or remove every trace of overlap.',control:'rotation',fault:{rotation:-16},source:ankle},
 {id:'ankle-centring',exam:'ankle-mortise',name:'Ankle mortise: joint off-centre',problem:'The mortise is angled sensibly but the joint is too close to one side of the field.',watch:'Locate the talar dome and both malleoli. See whether the joint moves together when you drag, without changing its shape.',steps:'Move the leg across the field until the ankle joint is centred. Keep rotation and tube angle still. Check both malleoli and the joint space after the move.',control:'across',fault:{across:62},source:ankle},
 {id:'ankle-lateral-heel',exam:'ankle-lateral',name:'Lateral ankle: heel clipped',problem:'The ankle is side-on, but the lower edge of the field cuts through the heel and the base of the fifth metatarsal.',watch:'Find the back of the calcaneus and the bump at the base of the fifth metatarsal. Check where they meet the lower edge of the exposed area.',steps:'Move the whole lower leg towards the top of the image. Keep limb rotation and tube angle still. Compare how the heel and fifth-metatarsal base come back into the field. Also check the distal tibia and fibula and joint alignment before accepting an image.',control:'axial',fault:{axial:-66},source:'https://www.rcr.ac.uk/career-development/audit-quality-improvement/auditlive-radiology-templates/adequacy-of-ankle-radiographs-in-trauma/'},
];
export const FIX_LIMITS:Record<Key,number>={rotation:35,across:75,axial:75,angle:24};
export function clampAdjustment(key:Key,value:number){return Number.isFinite(value)?Math.round(Math.max(-FIX_LIMITS[key],Math.min(FIX_LIMITS[key],value))):0;}
export function caseAdjustment(c:Case,worked=false):Adjustment{
 return {...NEUTRAL_FIX,...c.reference,...(worked?{}:c.fault)};
}
export function fixPosition(c:Case){
 const p=RADIOGRAPHIC_POSITIONS.find(x=>x.id===c.exam);if(!p)throw Error('Positioning exercise has no registered projection');
 return p;
}
export const axialDirection=(region:string)=>region==='Wrist'?-1:1;
const noElbow:ElbowModel={triangles:[],medial:[0,0,0],lateral:[1,0,0]};
export function positionFixImage(c:Case,model:RegionalMesh,m:Adjustment){
 const p=fixPosition(c),region=p.region as MeshRegion;
 const [dw,dh]=regionalDetectorCm(p),w=dw*10,h=dh*10,hinge=model.registration?.hinge;
 const axial=m.axial*axialDirection(region),flexion=region==='Knee'?25:0;
 const posed=poseRegionalMesh(model,region,p.projection,m.rotation,m.across,axial,flexion,hinge?.distalLayers,hinge?.pivot,hinge?.axis,hinge?.distalDirection);
 // Fixes change the pose or actual source angle, never the acquired bitmap.
 // Hold the field and detector response settings constant for comparison.
 const field={x:Math.round(w*.12),y:Math.round(h*.08),width:Math.round(w*.76),height:Math.round(h*.84)};
 const res=projectElbow(noElbow,{view:'AP',rotation:m.rotation,flexion,patientX:m.across,patientY:axial,tubeAngleDeg:m.angle,sidCm:p.exposure.sidCm,
  kVp:p.exposure.kVp,mAs:p.exposure.mAs,detector:{grid:!!p.exposure.grid,seed:73,quantumNoise:false,scatterStrength:.08},
  field},posed,{width:w,height:h});
 const heel=c.id==='ankle-lateral-heel'?ankleLateralCoverage(model,posed,m.angle,w,h,p.exposure.sidCm,field):undefined;
 const points=heel?.points??(c.id.startsWith('knee-')?kneeContourPoints(model,posed,c.control==='angle'?'inferior':'posterior',m.angle,w,h,p.exposure.sidCm):c.id==='wrist-centring'?wristCentringPoints(model,posed,m.angle,w,h,p.exposure.sidCm,field):[]);
 return {res,posed,points,coverage:heel?.coverage};
}
export type FixPoint={x:number;y:number;label:string;kind?:'target'};
function projectFixPoint(x:number,y:number,z:number,angle:number,w:number,h:number,sidCm:number){
 const sid=Math.max(700,sidCm*10),scale=sid/Math.max(1,sid-z);
 return {x:(w/2+x*scale)/w,y:(h/2-(y+z*Math.tan(angle*Math.PI/180))*scale)/h};
}
function wristCentringPoints(model:RegionalMesh,posed:ReturnType<typeof poseRegionalMesh>,angle:number,w:number,h:number,sidCm:number,field:ElbowField):FixPoint[]{
 // Lunate and capitate labels from the same atlas used for the exposure.
 // The midpoint of the two posed bounding-box centres is a reproducible
 // midcarpal region estimate, not a measured joint line or gap.
 const layers=['ta2-1252.l','ta2-1258.l'].map(id=>model.registration?.bones.indexOf(id)??-1);
 if(layers.some(l=>l<0))return [];
 const centres=layers.map(layer=>{
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<posed.layers.length;i++)if(posed.layers[i]===layer)
   for(let j=i*9;j<i*9+9;j++) {
    const k=j%3,v=posed.positions[j]!;
    lo[k]=Math.min(lo[k]!,v);hi[k]=Math.max(hi[k]!,v);
   }
  return lo.map((v,i)=>(v+hi[i]!)/2);
 });
 const [x,y,z]=centres[0]!.map((v,i)=>(v+centres[1]![i]!)/2);
 if(![x,y,z].every(Number.isFinite))return [];
 return [{...projectFixPoint(x!,y!,z!,angle,w,h,sidCm),label:'Model midcarpal region'},
         {x:(field.x+field.width/2)/w,y:(field.y+field.height/2)/h,label:'Exposure field centre',kind:'target'}];
}
function kneeContourPoints(model:RegionalMesh,posed:ReturnType<typeof poseRegionalMesh>,edge:'posterior'|'inferior',angle:number,w:number,h:number,sidCm:number):FixPoint[]{
 const hinge=model.registration?.hinge,layer=model.registration?.bones.indexOf('ta2-1360.l')??-1;
 if(!hinge||layer<0)return [];
 const [cx,cy]=hinge.pivot;
 const out:(FixPoint|undefined)[]=[undefined,undefined];
 // Sample the two outer halves of the distal femur on the actual posed
 // femur triangles. These are model extrema, not clinical point labels.
 for(let i=0;i<model.layers.length;i++)if(model.layers[i]===layer)for(let j=i*9;j<i*9+9;j+=3){
  if(model.positions[j+1]>cy+37||Math.abs(model.positions[j]-cx)<10)continue;
  const side=model.positions[j]<cx?0:1;
  const p={...projectFixPoint(posed.positions[j]!,posed.positions[j+1]!,posed.positions[j+2]!,angle,w,h,sidCm),label:'Sampled condyle '+(side+1)};
  const previous=out[side];
  if(!previous||(edge==='posterior'?p.x>previous.x:p.y>previous.y))out[side]=p;
 }
 return out.filter((p):p is FixPoint=>!!p);
}

export type FixCoverage={label:string;outsideMm:number};
function ankleLateralCoverage(model:RegionalMesh,posed:ReturnType<typeof poseRegionalMesh>,angle:number,w:number,h:number,sidCm:number,field:ElbowField){
 const items=[{id:'ta2-1468.l',label:'Calcaneus'},{id:'ta2-1502.l',label:'Fifth-metatarsal base',base:true}];
 const points:FixPoint[]=[],coverage:FixCoverage[]=[];
 for(const item of items){
  const layer=model.registration?.bones.indexOf(item.id)??-1;
  if(layer<0)continue;
  let minNativeZ=Infinity;
  // The fifth metatarsal runs heel to toe along the packed ankle's Z.
  // Sample its native proximal 12 mm, not a crop in detector coordinates.
  if(item.base)for(let i=0;i<model.layers.length;i++)if(model.layers[i]===layer)
   for(let j=i*9+2;j<i*9+9;j+=3)minNativeZ=Math.min(minNativeZ,model.positions[j]);
  let loX=Infinity,loY=Infinity,hiX=-Infinity,hiY=-Infinity;
  for(let i=0;i<posed.layers.length;i++)if(posed.layers[i]===layer)
   for(let j=i*9;j<i*9+9;j+=3){
    if(item.base&&model.positions[j+2]>minNativeZ+12)continue;
    const {x,y}=projectFixPoint(posed.positions[j],posed.positions[j+1],posed.positions[j+2],angle,w,h,sidCm);
    loX=Math.min(loX,x);loY=Math.min(loY,y);hiX=Math.max(hiX,x);hiY=Math.max(hiY,y);
   }
  if(![loX,loY,hiX,hiY].every(Number.isFinite))continue;
  const outsideMm=Math.max(0,field.x-loX*w,hiX*w-field.x-field.width,field.y-loY*h,hiY*h-field.y-field.height);
  coverage.push({label:item.label,outsideMm});
  points.push({x:(loX+hiX)/2,y:(loY+hiY)/2,label:item.label+' model region'});
 }
 return {points,coverage};
}
