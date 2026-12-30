import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decodeRegionalMesh,poseRegionalMesh,withRegionalEnvelope,type RegionalRegistration} from '../src/core/regional-mesh';
import {footObliqueBeyondReceptor,footObliqueCapture} from '../src/core/foot-oblique-field';
import {positionCorrection} from '../src/core/position-correction';
import {footDpTarget} from '../src/core/foot-dp-field';
import {seatFootOnTable} from '../src/core/mesh-table-support';
import {teachingTarget,critiqueExposure,type Field} from '../src/core/manual-exposure';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';
import {projectElbow,type ElbowSettings} from '../src/core/mesh-elbow';

const p='public/anatomy/regional/foot',w=240,h=300;
const registration=JSON.parse(readFileSync(p+'.json','utf8')) as RegionalRegistration;
const mesh=withRegionalEnvelope({...decodeRegionalMesh(Uint8Array.from(readFileSync(p+'.bin')).buffer),registration});
const geometry={beam:'vertical' as const,detectorWidthMm:w,detectorHeightMm:h};
const exam=RADIOGRAPHIC_POSITIONS.find(p=>p.id==='foot-oblique')!;
const detector={width:w,height:h};
const dummy={triangles:[],medial:[0,0,0] as [number,number,number],lateral:[1,0,0] as [number,number,number]};
const third=registration.bones.indexOf('ta2-x-third-metatarsal-bone.l');
assert.ok(third>=0);

for (const [rotation,x,y,sidCm,tubeAngleDeg] of [[0,0,0,110,0],[12,24,0,110,0],[-45,0,0,110,0],[0,0,-22,110,0],[15,24,-28,125,-10],[20,100,0,110,0]]){
 const pose=seatFootOnTable(poseRegionalMesh(mesh,'Foot','Oblique',rotation,x,y),geometry).pose;
 const settings:ElbowSettings={view:'AP',rotation,flexion:0,patientX:x,patientY:y,kVp:57,mAs:2,sidCm,tubeAngleDeg,
  field:{x:0,y:0,width:w,height:h},detector:{grid:false,seed:2,quantumNoise:false}};
 const target=teachingTarget(exam,pose,w,h,settings),c=target.centering;
 assert.ok(c);
 const before={x:x+24,y:30-y,width:192,height:240};
 // Independent focal-ray intersection, with the source in the
 // acquisition frame, then map to top-left-origin detector coordinates.
 const sid=sidCm*10,fy=-sid*Math.tan(tubeAngleDeg*Math.PI/180);
 const onPlate=(i:number)=>{
  const a=pose.positions[i],b=pose.positions[i+1],z=pose.positions[i+2],f=sid/(sid-z);
  return [120+a*f,150-(fy+(b-fy)*f)];
 };
 const foot:number[][]=[],met:number[][]=[];
 for(let t=0;t<pose.layers.length;t++){
  const l=pose.layers[t],n=registration.bones[l];
  if(!n||n==='ta2-1397.l'||n==='ta2-1427.l')continue;
  for(let i=t*9;i<t*9+9;i+=3){
   const q=onPlate(i);foot.push(q);
   if(l===third)met.push([...q,pose.positions[i+1]]);
  }
 }
 const min=(a:number[][],i:number)=>a.reduce((m,v)=>Math.min(m,v[i]),Infinity);
 const max=(a:number[][],i:number)=>a.reduce((m,v)=>Math.max(m,v[i]),-Infinity);
 const cap=met.filter(v=>v[2]<=min(met,2)+4);
 for(const [actual,expected] of [[c.x,(min(cap,0)+max(cap,0))/2],[c.y,(min(cap,1)+max(cap,1))/2],
  [target.field.x,min(foot,0)-8],[target.field.y,min(foot,1)-8],
  [target.field.x+target.field.width,max(foot,0)+8],[target.field.y+target.field.height,max(foot,1)+8]])assert.ok(Math.abs(actual-expected)<1e-8);
 if(!x&&!y&&!rotation){
  assert.ok(c.y>159&&c.y<161,'neutral target is not the generic midpoint at row 150');
  assert.ok(max(foot,1)>before.y+before.height,'former guide cuts the modelled heel');
 }
 assert.ok(target.footObliqueBones);
 const {footObliqueBones:bounds}=target;
 assert.ok(Math.abs(bounds.y+bounds.height-max(foot,1))<1e-8);
 if(y===-22){
  const bottom=bounds.y+bounds.height,guideBottom=target.field.y+target.field.height;
  assert.ok(bottom>294&&bottom<295&&guideBottom>302&&guideBottom<303);
  assert.ok(footObliqueBeyondReceptor(target.field,w,h));
  assert.ok(!footObliqueBeyondReceptor(bounds,w,h));
  assert.equal(footObliqueCapture(bounds,target.field,settings.field,w,h),'margin-only');
  assert.deepEqual(positionCorrection(target.field,settings.field,w,h,bounds).corrections,[]);
  assert.ok(positionCorrection(target.field,settings.field,w,h).corrections.some(c=>c.kind==='patient'&&c.direction==='up'),'old padded guide produces a false move');
  const short={...settings.field,height:286};
  assert.equal(footObliqueCapture(bounds,target.field,short,w,h),'bone-clipped');
  assert.deepEqual(positionCorrection(target.field,short,w,h,bounds).corrections,[{kind:'field',direction:'down',mm:bottom-286}]);
  const clipped=projectElbow(dummy,{...settings,field:short},pose,detector);
  const full=projectElbow(dummy,settings,pose,detector);
  let restored=0;
  for(let i=0;i<full.fieldMask.length;i++){
   if(clipped.fieldMask[i])assert.equal(clipped.lineIntegral[i],full.lineIntegral[i]);
   const row=Math.floor(i/w)+.5;
   if(row<=bottom&&row>=286&&!clipped.fieldMask[i]&&full.lineIntegral[i]>.1)restored++;
  }
  assert.ok(restored>50);
  console.log('Margin only', {bottom,guideBottom,restored});
 }
 if(y===-28){
  assert.equal(footObliqueCapture(bounds,target.field,settings.field,w,h),'off-receptor');
  const correction=positionCorrection(target.field,settings.field,w,h,bounds);
  assert.ok(!correction.oversize&&correction.corrections.some(c=>c.kind==='patient'&&c.direction==='up'));
  assert.ok(correction.corrections.every(c=>c.kind==='patient'));
  const {fieldMask,lineIntegral}=projectElbow(dummy,settings,pose,detector);
  const data={fieldMask,lineIntegral},old=critiqueExposure(exam,settings,before,w,h,data),actual=critiqueExposure(exam,settings,target.field,w,h,data,c);
  assert.equal(old.coverage,100);
  assert.ok(max(foot,1)>305&&actual.coverage<95,'full receptor cannot recover the clipped heel');
  const centered:Field={x:c.x-35,y:c.y-35,width:70,height:70};
  const limited=critiqueExposure(exam,{...settings,field:centered},target.field,w,h,data,c);
  assert.ok(Math.abs(limited.dx)+Math.abs(limited.dy)<1e-8&&limited.coverage<25,'accurate centring does not mean sufficient collimation');
  console.log('Former rectangle: 100%; registered',actual.coverage.toFixed(1)+'%; heel at detector row',max(foot,1).toFixed(1),'of',h);
 }
 // Lateral still uses its unchanged approximate teaching rectangle.
 const lateral=RADIOGRAPHIC_POSITIONS.find(p=>p.id==='foot-lateral')!;
 const adjacent=teachingTarget(lateral,pose,w,h,settings);
 for(const k of Object.keys(before) as (keyof Field)[])assert.ok(Math.abs(adjacent.field[k]-before[k])<1e-8);
 assert.equal(adjacent.centering,undefined);
 // DP deliberately has its own #65 guide and beam. Use the real DP
 // pose, not the oblique geometry supplied to this view's guide.
 const dp=RADIOGRAPHIC_POSITIONS.find(p=>p.id==='foot-dp')!;
 const dpPose=seatFootOnTable(poseRegionalMesh(mesh,'Foot','DP',rotation,x,y),geometry).pose;
 const dpSettings={...settings,tubeAngleDeg:dp.tubeAngleDeg};
 const dpExpected=footDpTarget(dpPose,w,h,sidCm,dp.tubeAngleDeg);
 assert.ok(dpExpected?.centering);
 const dpActual=teachingTarget(dp,dpPose,w,h,dpSettings);
 assert.deepEqual(dpActual,dpExpected);
 assert.notDeepEqual(dpActual.centering,target.centering);
}
console.log('Oblique foot: 6 poses, independent detector projection, positioned source landmarks, clipping and neighbour control verified');

const testBones={x:90,y:140,width:50,height:64.41};
assert.equal(footObliqueCapture(testBones,testBones,{x:0,y:0,width:w,height:204.5},w,h),'bone-clipped');
assert.equal(footObliqueCapture(testBones,testBones,{x:0,y:0,width:w,height:204.6},w,h),'guide-captured');

assert.deepEqual(positionCorrection(testBones,{x:0,y:0,width:w,height:204.5},w,h,testBones).corrections,[{kind:'field',direction:'down',mm:testBones.y+testBones.height-204}]);
assert.deepEqual(positionCorrection(testBones,{x:0,y:0,width:w,height:204.6},w,h,testBones).corrections,[]);
