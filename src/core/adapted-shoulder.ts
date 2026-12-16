// Virtual geometry for a positioning exercise, not an acquisition model.
export const ADAPTED_SHOULDER_ID='shoulder-garth-upright-setup';
export const ADAPTED_SHOULDER_TITLE='Garth shoulder · Apical oblique';
const DEG=Math.PI/180, TUBE_Z=720, SHOULDER_OFFSET=173, TORSO_WIDTH=165, TORSO_DEPTH=76, SHOULDER_RADIUS=30;
export const SHOULDER_CHAIR={minMm:380,maxMm:540,defaultMm:455};
const SEATED_SHOULDER_ABOVE_SEAT_MM=625;
export const SHOULDER_DETECTOR={width:240,height:300};
export type ShoulderSide='Left'|'Right';
export type ShoulderPosture='Standing'|'Seated';
export type ShoulderSetup={patientX:number;bodyDepth:number;obliquity:number;tubeX:number;tubeY:number;caudal:number;buckyX:number;buckyY:number;seatHeight:number};
export type RoomPoint=[number,number,number];

function chairHeight(mm:number){
 return Number.isFinite(mm)?Math.max(SHOULDER_CHAIR.minMm,Math.min(SHOULDER_CHAIR.maxMm,mm)):SHOULDER_CHAIR.defaultMm;
}

// Exact axis-aligned bounds of the perspective projection of the schematic
// shoulder sphere. The bounds are not an anatomy or collimation mask.
function jointFootprint(target:RoomPoint,source:RoomPoint,receiver:RoomPoint){
 if(target[2]<=SHOULDER_RADIUS||target[2]+SHOULDER_RADIUS>=source[2])return null;
 const d=source[2]-target[2],r=SHOULDER_RADIUS;
 const [x,y]=[0,1].map(i=>{
  const u=target[i]-source[i],spread=r*Math.sqrt(d*d+u*u-r*r),denom=d*d-r*r;
  return [-spread,spread].map(v=>source[i]-receiver[i]+source[2]*(u*d+v)/denom);
 });
 const w=SHOULDER_DETECTOR.width/2,h=SHOULDER_DETECTOR.height/2;
 const edges=[...(x[0]<-w?['left']:[]),...(x[1]>w?['right']:[]),...(y[0]<-h?['bottom']:[]),...(y[1]>h?['top']:[])];
 const outside=x[1]<=-w||x[0]>=w||y[1]<=-h||y[0]>=h;
 return {x:x[0],y:y[0],width:x[1]-x[0],height:y[1]-y[0],edges,
  coverage:outside?'outside' as const:edges.length?'clipped' as const:'fits' as const};
}

// World X: patient left in neutral, Y: superior, Z: anterior / towards source.
// The upright receptor is fixed at Z=0; only X and Y are adjustable.
export function shoulderGeometry(g:ShoulderSetup,side:ShoulderSide,posture:ShoulderPosture){
 const sign=side==='Left'?1:-1,rot=sign*g.obliquity*DEG;
 const seatHeight=posture==='Seated'?chairHeight(g.seatHeight):null;
 const y=seatHeight===null?1390:seatHeight+SEATED_SHOULDER_ABOVE_SEAT_MM;
 const body:RoomPoint=[g.patientX,y,g.bodyDepth];
 const joint=(s:number):RoomPoint=>[body[0]+s*SHOULDER_OFFSET*Math.cos(rot),y,body[2]-s*SHOULDER_OFFSET*Math.sin(rot)];
 const target=joint(sign),far=joint(-sign);
 const posterior=Math.min(g.bodyDepth-Math.hypot(TORSO_WIDTH*Math.sin(rot),TORSO_DEPTH*Math.cos(rot)),target[2]-SHOULDER_RADIUS,far[2]-SHOULDER_RADIUS);
 const source:RoomPoint=[g.tubeX,g.tubeY,TUBE_Z],receiver:RoomPoint=[g.buckyX,g.buckyY,0];
 const angle=g.caudal*DEG,direction:RoomPoint=[0,-Math.sin(angle),-Math.cos(angle)];
 const t=direction[2]<-1e-6?-TUBE_Z/direction[2]:NaN;
 const impact:RoomPoint|null=Number.isFinite(t)?[source[0]+t*direction[0],source[1]+t*direction[1],0]:null;
 const offset:RoomPoint=[target[0]-source[0],target[1]-source[1],target[2]-source[2]];
 const along=offset.reduce((sum,n,i)=>sum+n*direction[i],0);
 // Distance to the actual source-to-receptor segment, not the infinite
 // continuation of a ray behind the Bucky.
 const onSegment=Math.max(0,Math.min(t,along));
 const beamMiss=Number.isFinite(onSegment)?Math.hypot(...offset.map((n,i)=>n-onSegment*direction[i])):Infinity;
 const detectorMiss=impact?Math.hypot(impact[0]-receiver[0],impact[1]-receiver[1]):Infinity;
 const hits=!!impact&&Math.abs(impact[0]-receiver[0])<=SHOULDER_DETECTOR.width/2&&Math.abs(impact[1]-receiver[1])<=SHOULDER_DETECTOR.height/2;
 const footprint=jointFootprint(target,source,receiver);
 const aligned=footprint?.coverage==='fits'&&posterior>=0&&posterior<=35&&beamMiss<=15&&detectorMiss<=15&&hits&&Math.abs(g.caudal-45)<=3&&Math.abs(g.obliquity-45)<=3;
 return {body,seatHeight,rotation:rot/DEG,target,far,posterior,source,receiver,impact,direction,beamMiss,detectorMiss,hits,aligned,footprint};
}
export type ShoulderGeometry=ReturnType<typeof shoulderGeometry>;
export function referenceShoulderSetup(side:ShoulderSide,posture:ShoulderPosture,seatHeight=SHOULDER_CHAIR.defaultMm):ShoulderSetup{
 const config:ShoulderSetup={patientX:0,bodyDepth:157,obliquity:45,tubeX:0,tubeY:0,caudal:45,buckyX:0,buckyY:0,seatHeight:chairHeight(seatHeight)};
 const {target,source}=shoulderGeometry(config,side,posture);
 return {...config,tubeX:target[0],tubeY:target[1]+source[2]-target[2],buckyX:target[0],buckyY:target[1]-target[2]};
}
export function initialShoulderSetup():ShoulderSetup{
 const g=referenceShoulderSetup('Left','Standing');
 return {...g,patientX:-32,bodyDepth:185,obliquity:25,caudal:32,buckyY:g.buckyY-30};
}
