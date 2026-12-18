import {regionalScatterModel} from './detector-physics';
import {regionalDetectorCm} from './detector-workspace';
import {footDpTarget} from './foot-dp-field';
import {seatFootOnTable,supportMeshOnTable} from './mesh-table-support';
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
const ankle='https://pubmed.ncbi.nlm.nih.gov/11858329/';
export const POSITION_FIX_CASES:readonly Case[]=[
 {id:'knee-rotation',exam:'knee-lateral',name:'Lateral knee: separated condyles',problem:'The rear outlines of the femoral condyles are separated side to side.',watch:'Compare the posterior outlines at the bottom of the femur. Follow both contours, not just the edge of the patella.',steps:'Rotate the whole limb in small steps until the rear outlines overlap more closely. If a trial rotation separates them further, reverse it. Do not use an up/down tube angle to conceal a sideways split.',control:'rotation',fault:{rotation:16},reference:{angle:-5},source:knee},
 {id:'knee-angle',exam:'knee-lateral',name:'Lateral knee: condyles at different heights',problem:'One condylar outline sits higher than the other after the knee is close to side-on.',watch:'Check the inferior contours of both femoral condyles. The starting error in this exercise is tube angulation, not a different flexion angle.',steps:'Keep the limb rotation still. Adjust cranial or caudal tube angle in small steps and compare where the lower outlines fall. In practice also check limb support; a height difference alone does not prove the tube was angled incorrectly.',control:'angle',fault:{angle:-16},reference:{angle:-5},source:knee},
 {id:'knee-centring',exam:'knee-lateral',name:'Lateral knee: joint too low in the field',problem:'The femorotibial region sits near the bottom of the field. The knee is already close to side-on.',watch:'Find where the distal femur meets the proximal tibia. Compare its position with the centre of the exposed field; the patella alone is not the centring landmark.',steps:'Move the whole limb cranially (towards the top of this detector image) to bring the knee joint towards the field centre. Keep the rotation and tube angle still. Recheck inclusion of the distal femur, proximal tibia and patella. This exercise isolates centring, not when to repeat an actual exposure.',control:'axial',fault:{axial:-34},reference:{across:-7,axial:33,angle:-5},source:knee},
 {id:'wrist-rotation',exam:'wrist-lateral',name:'Lateral wrist: forearm rotated',problem:'The distal radius and ulna do not have the expected lateral relationship.',watch:'Look at the distal radius and ulna and compare the pisiform with the scaphoid and capitate. Do not decide from only one outline.',steps:'Rotate the forearm and hand together in small steps. Avoid twisting just the hand at the wrist. Compare the carpal and distal forearm relationships with the worked image.',control:'rotation',fault:{rotation:-19},source:wrist},
 {id:'wrist-centring',exam:'wrist-lateral',name:'Lateral wrist: joint too close to field edge',problem:'The wrist is near the edge even though the image is approximately side-on.',watch:'Locate the distal radius, carpus and base of the metacarpals before deciding which way to move.',steps:'Move the entire wrist and forearm together towards the field centre. Do not change their rotation to solve a centring problem. Recheck that the required distal forearm and carpal anatomy are included.',control:'axial',fault:{axial:63},source:wrist},
 {id:'ankle-rotation',exam:'ankle-mortise',name:'Ankle mortise: joint space obscured',problem:'The starting view is closer to AP than the target mortise, with more lateral overlap.',watch:'Compare the tibiotalar and lateral joint spaces and the overlap of the distal tibia and fibula.',steps:'Rotate the whole lower limb medially towards a mortise view rather than twisting just the foot. Compare small adjustments: the aim is to see the joint space, not to force a universal angle or remove every trace of overlap.',control:'rotation',fault:{rotation:-16},source:ankle},
 {id:'ankle-centring',exam:'ankle-mortise',name:'Ankle mortise: joint off-centre',problem:'The mortise is angled sensibly but the joint is too close to one side of the field.',watch:'Locate the talar dome and both malleoli. See whether the joint moves together when you drag, without changing its shape.',steps:'Move the leg across the field until the ankle joint is centred. Keep rotation and tube angle still. Check both malleoli and the joint space after the move.',control:'across',fault:{across:62},reference:{across:9},source:ankle},
 {id:'ankle-lateral-heel',exam:'ankle-lateral',name:'Lateral ankle: heel clipped',problem:'The ankle is side-on, but the lower edge of the field cuts through the heel and the base of the fifth metatarsal.',watch:'Find the back of the calcaneus and the bump at the base of the fifth metatarsal. Check where they meet the lower edge of the exposed area.',steps:'Move the whole lower leg towards the top of the image. Keep limb rotation and tube angle still. Compare how the heel and fifth-metatarsal base come back into the field. Also check the distal tibia and fibula and joint alignment before accepting an image.',control:'axial',fault:{axial:-66},source:'https://www.rcr.ac.uk/career-development/audit-quality-improvement/auditlive-radiology-templates/adequacy-of-ankle-radiographs-in-trauma/'},
 {id:'foot-dp-angle',exam:'foot-dp',name:'DP foot: midfoot overlap',problem:'The foot is flat and the midfoot is in the field, but in this setup the bones overlap more than in the target DP view.',watch:'Find the bases of the metatarsals. Compare their outlines with the adjacent tarsal bones as you change one control at a time.',steps:'Keep the sole supported and the foot still. In this model, angle the beam 10° towards the heel and compare the midfoot with the starting image. Dragging the foot can move the metatarsal base on the detector, but cannot reproduce the same projection. Some hindfoot overlap remains. This exercise compares setups, not whether to repeat a clinical exposure.',control:'angle',fault:{angle:0},reference:{angle:-10},source:'https://www.bofas.org.uk/hyperbook/radiology/1-radiographic-views'},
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
 const rawPose=poseRegionalMesh(model,region,p.projection,m.rotation,m.across,axial,flexion,hinge?.distalLayers,hinge?.pivot,hinge?.axis,hinge?.distalDirection);
 // Match Radiography's finite tabletop and detector clearance before
 // generating either the learner's radiograph or its revealed landmarks.
 const support={detectorWidthMm:w,detectorHeightMm:h,beam:p.beam};
 const {pose:posed,correctionMm:tableSupportMm}=region==='Foot'?seatFootOnTable(rawPose,support):region==='Knee'||region==='Wrist'
  ?supportMeshOnTable(rawPose,support)
  :{pose:rawPose,correctionMm:0};
 // Fixes change the pose or actual source angle, never the acquired bitmap.
 // Hold the field and detector response settings constant for comparison.
 const field=c.id==='foot-dp-angle'?{x:10,y:20,width:w-20,height:h-40}:{x:Math.round(w*.12),y:Math.round(h*.08),width:Math.round(w*.76),height:Math.round(h*.84)};
 const res=projectElbow(noElbow,{view:'AP',rotation:m.rotation,flexion,patientX:m.across,patientY:axial,tubeAngleDeg:m.angle,sidCm:p.exposure.sidCm,
  kVp:p.exposure.kVp,mAs:p.exposure.mAs,detector:{grid:!!p.exposure.grid,seed:73,quantumNoise:false,scatterStrength:.08,scatterModel:regionalScatterModel(region,p.projection,model.registration?.sourceKind)},
  field},posed,{width:w,height:h});
 const heel=c.id==='ankle-lateral-heel'?ankleLateralCoverage(model,posed,m.angle,w,h,p.exposure.sidCm,field):undefined;
 const foot=c.id==='foot-dp-angle'?footDpTarget(posed,w,h,p.exposure.sidCm,m.angle)?.centering:undefined;
 const footPoints:FixPoint[]=foot&&foot.x>=0&&foot.x<w&&foot.y>=0&&foot.y<h&&res.fieldMask[Math.floor(foot.y)*w+Math.floor(foot.x)]
  ?[{x:foot.x/w,y:foot.y/h,label:'Model third metatarsal base'}]:[];
 const points=c.id==='foot-dp-angle'?footPoints:c.id==='knee-centring'?kneeCentringPoints(model,posed,m.rotation,m.angle,w,h,p.exposure.sidCm,field):c.id.startsWith('knee-')?kneeContourPoints(model,posed,c.control==='angle'?'inferior':'posterior',m.angle,w,h,p.exposure.sidCm):c.id==='wrist-rotation'?wristRotationPoints(model,posed,m.angle,w,h,p.exposure.sidCm,res.fieldMask):c.id==='wrist-centring'?wristCentringPoints(model,posed,m.angle,w,h,p.exposure.sidCm,field):c.id==='ankle-centring'?ankleCentringPoints(model,posed,m.angle,w,h,p.exposure.sidCm,field):heel?.points??[];
 const ankleOverlap=c.id==='ankle-rotation'?projectedAnkleOverlap(model,posed,m.angle,w,h,p.exposure.sidCm,field):undefined;
 return {res,posed,points,tableSupportMm,coverage:heel?.coverage,ankleOverlap};
}
export type FixPoint={x:number;y:number;label:string;kind?:'target'};
function projectFixPoint(x:number,y:number,z:number,angle:number,w:number,h:number,sidCm:number){
 const sid=Math.max(700,sidCm*10),scale=sid/Math.max(1,sid-z);
 return {x:(w/2+x*scale)/w,y:(h/2-(y+z*Math.tan(angle*Math.PI/180))*scale)/h};
}
export type AnkleOverlap={y:number;left:number;right:number;mm:number};
function projectedAnkleOverlap(model:RegionalMesh,posed:ReturnType<typeof poseRegionalMesh>,angle:number,w:number,h:number,sidCm:number,field:ElbowField):AnkleOverlap|undefined{
 const layers=['ta2-1397.l','ta2-1427.l','ta2-1448.l'].map(id=>model.registration?.bones.indexOf(id)??-1);
 if(layers.some(l=>l<0))return undefined;
 const [tibia,fibula,talus]=layers;
 let top=Infinity,talusLeft=Infinity,talusRight=-Infinity;
 const edges:[number,number][][]=[[],[]];
 const project=(i:number)=>projectFixPoint(posed.positions[i]!,posed.positions[i+1]!,posed.positions[i+2]!,angle,w,h,sidCm);
 for(let t=0;t<posed.layers.length;t++)if(posed.layers[t]===talus)for(const k of [0,3,6]){
  const {x,y}=project(t*9+k);top=Math.min(top,y);talusLeft=Math.min(talusLeft,x);talusRight=Math.max(talusRight,x);
 }
 // Follow the projected talus rather than a fixed row on the detector.
 // This is a model teaching sample, not a clinical syndesmosis measurement.
 const y=top-10/h;
 if(!Number.isFinite(y)||y*h<field.y||top*h>=field.y+field.height||
    talusLeft*w<field.x||talusRight*w>=field.x+field.width)return undefined;
 for(let t=0;t<posed.layers.length;t++){
  const l=posed.layers[t],b=l===tibia?0:l===fibula?1:-1;if(b===-1)continue;
  const p=[0,3,6].map(k=>project(t*9+k)),hits:number[]=[];
  for(let i=0;i<3;i++){
   const a=p[i]!,c=p[(i+1)%3]!;
   if((a.y<=y&&y<c.y)||(c.y<=y&&y<a.y))hits.push(a.x+(c.x-a.x)*(y-a.y)/(c.y-a.y));
  }
  if(hits.length===2)edges[b]!.push([Math.min(...hits),Math.max(...hits)]);
 }
 function union(list:[number,number][]){
  const out:[number,number][]=[];
  for(const segment of list.sort((a,b)=>a[0]-b[0])){
   const tail=out[out.length-1];
   if(tail&&segment[0]<=tail[1]+1e-7)tail[1]=Math.max(tail[1],segment[1]);else out.push(segment);
  }
  return out;
 }
 const [a,b]=edges.map(union);
 if(!a?.length||!b?.length||[...a,...b].some(([x,z])=>x*w<field.x||z*w>=field.x+field.width))return undefined;
 const intersections=a.flatMap(t=>b.map(f=>[Math.max(t[0],f[0]),Math.min(t[1],f[1])] as const)).filter(([left,right])=>right>left);
 // Do not claim a filled stretch across disjoint projected intersections.
 if(intersections.length>1)return undefined;
 const [left,right]=intersections[0]??[b[0]![0],b[0]![0]];
 return {y,left,right,mm:(right-left)*w};
}
function fieldCentrePoint(field:ElbowField,w:number,h:number):FixPoint{
 return {x:(field.x+field.width/2)/w,y:(field.y+field.height/2)/h,label:'Exposure field centre',kind:'target'};
}
function ankleCentringPoints(model:RegionalMesh,posed:ReturnType<typeof poseRegionalMesh>,angle:number,w:number,h:number,sidCm:number,field:ElbowField):FixPoint[]{
 // TA2 1448: left talus. Use the projected bounds of the posed bone as
 // a repeatable landmark, not a joint line, dome, or clinical centring point.
 const layer=model.registration?.bones.indexOf('ta2-1448.l')??-1;
 if(layer<0)return [];
 let xmin=Infinity,xmax=-Infinity,ymin=Infinity,ymax=-Infinity;
 for(let i=0;i<posed.layers.length;i++)if(posed.layers[i]===layer)
  for(let j=i*9;j<i*9+9;j+=3){
   const {x,y}=projectFixPoint(posed.positions[j]!,posed.positions[j+1]!,posed.positions[j+2]!,angle,w,h,sidCm);
   xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);ymin=Math.min(ymin,y);ymax=Math.max(ymax,y);
  }
 if(!(xmax>xmin&&ymax>ymin))return [];
 return [{x:(xmin+xmax)/2,y:(ymin+ymax)/2,label:'Model talus bounds centre'},fieldCentrePoint(field,w,h)];
}
function wristRotationPoints(model:RegionalMesh,posed:ReturnType<typeof poseRegionalMesh>,angle:number,w:number,h:number,sidCm:number,mask:Uint8Array):FixPoint[]{
 // Sample both projected outlines on the same captured detector row, just
 // proximal to their distal tips on this registered wrist. This is not DRUJ
 // joint space, a carpal alignment metric or a clinical threshold.
 const layers=['ta2-1210.l','ta2-1230.l'].map(id=>model.registration?.bones.indexOf(id)??-1);
 if(layers.some(l=>l<0))return [];
 const project=(t:number,k:number)=>{const i=t*9+k;return projectFixPoint(posed.positions[i]!,posed.positions[i+1]!,posed.positions[i+2]!,angle,w,h,sidCm);};
 const tris=layers.map(l=>Array.from(posed.layers.keys()).filter(i=>posed.layers[i]===l).map(t=>[0,3,6].map(k=>project(t,k))));
 const ends=tris.map(ps=>ps.reduce((y,tri)=>Math.min(y,...tri.map(p=>p.y)),Infinity));
 // Distal tips are uppermost in the simulator's lateral wrist convention.
 const row=Math.floor(Math.max(...ends)*h+12),y=(row+.5)/h;
 if(!Number.isInteger(row)||row<0||row>=h)return [];
 const bounds=tris.map(ps=>{
  let lo=Infinity,hi=-Infinity;
  for(const tri of ps)for(let i=0;i<3;i++){
   const a=tri[i]!,b=tri[(i+1)%3]!;
   if((a.y<=y&&y<b.y)||(b.y<=y&&y<a.y)){
    const x=a.x+(b.x-a.x)*(y-a.y)/(b.y-a.y);lo=Math.min(lo,x);hi=Math.max(hi,x);
   }
  }
  return [lo,hi] as const;
 });
 if(bounds.some(([lo,hi])=>!Number.isFinite(lo)||hi<=lo||lo<0||hi>=1||!mask[row*w+Math.floor(lo*w)]||!mask[row*w+Math.floor(hi*w)]))return [];
 return bounds.map(([lo,hi],i)=>({x:(lo+hi)/2,y,label:i===0?'Model distal radius outline midpoint':'Model distal ulna outline midpoint'}));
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
         fieldCentrePoint(field,w,h)];
}
function kneeCentringPoints(model:RegionalMesh,posed:ReturnType<typeof poseRegionalMesh>,rotation:number,angle:number,w:number,h:number,sidCm:number,field:ElbowField):FixPoint[]{
 const hinge=model.registration?.hinge,femur=model.registration?.bones.indexOf('ta2-1360.l')??-1;
 const triangle=femur<0?-1:model.layers.indexOf(femur);
 if(!hinge||triangle<0||hinge.distalLayers.includes(femur))return [];
 const anchor=triangle*9;
 // The hinge midpoint is authored from two source knee landmarks. A
 // proximal femur anchor carries its exact rigid rotation and depth offset;
 // flexion around the same hinge leaves the pivot itself invariant.
 const dx=hinge.pivot[0]-model.positions[anchor],dy=hinge.pivot[1]-model.positions[anchor+1],dz=hinge.pivot[2]-model.positions[anchor+2];
 const theta=(90+rotation)*Math.PI/180,c=Math.cos(theta),s=Math.sin(theta);
 const x=posed.positions[anchor]+dx*c-dz*s,y=posed.positions[anchor+1]+dy,z=posed.positions[anchor+2]+dx*s+dz*c;
 if(![x,y,z].every(Number.isFinite))return [];
 return [{...projectFixPoint(x,y,z,angle,w,h,sidCm),label:'Model knee joint region'},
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
