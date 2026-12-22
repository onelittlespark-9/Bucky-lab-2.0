import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {loadRegisteredChestCandidate,poseRegionalMesh} from '../src/core/regional-mesh';
import {paScapularOverlap} from '../src/core/pa-scapular-overlap';
import {paReviewField,PA_REVIEW_LOWER_EDGE_MM} from '../src/core/learning-evidence';
import {checkPaChestField} from '../src/core/pa-chest-field-guide';
import {teachingTarget} from '../src/core/manual-exposure';
import {projectElbow,type ElbowSettings} from '../src/core/mesh-elbow';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';

const dir='public/anatomy/radregistry-chest';
const [raw,meta]=await Promise.all([readFile(dir+'/chest.meshpack.bin'),readFile(dir+'/chest.json','utf8')]);
const mesh=await loadRegisteredChestCandidate(new File([new Uint8Array(gunzipSync(raw))],'chest.bin'),new File([meta],'chest.json'));
const pa=RADIOGRAPHIC_POSITIONS.find(p=>p.id==='chest-pa-erect')!;
const ap=RADIOGRAPHIC_POSITIONS.find(p=>p.id==='chest-ap')!;
const w=350,h=430,wide={x:0,y:0,width:w,height:h},tight={x:17.5,y:27.5,width:315,height:315};
const s:ElbowSettings={view:'AP',flexion:0,patientX:0,patientY:0,rotation:0,kVp:125,mAs:2,sidCm:180,tubeAngleDeg:0,field:wide};
const pose=poseRegionalMesh(mesh,'Chest',pa.projection,0,0,0);
const source=mesh.registration?.sourceKind;
const p=teachingTarget(pa,pose,w,h,s,source).paChest!;
assert.ok(p&&p.lungs.length===2);
assert.deepEqual(p.field,{x:16,y:42,width:318,height:301});
assert.ok(checkPaChestField(p,p.field,w,h).marginFits);
assert.ok(!checkPaChestField(p,p.field,w,h).lateralRibCut);
const lateralClipped=checkPaChestField(p,{x:25,y:42,width:300,height:301},w,h);assert.ok(lateralClipped.allLungsFit&&lateralClipped.lateralRibCut);
assert.ok(checkPaChestField(p,p.field,w,h).belowLungsMm!>6&&checkPaChestField(p,p.field,w,h).belowLungsMm!<7);
assert.equal(teachingTarget(pa,pose,w,h,s).paChest,undefined);
assert.equal(teachingTarget(ap,pose,w,h,s,source).paChest,undefined);
assert.equal(teachingTarget(pa,{...pose,layers:pose.layers.map(i=>i===pose.chestLayerNames?.indexOf('lung_r')?0:i)},w,h,s,source).paChest,undefined);
const check=(field=wide)=>checkPaChestField(p,field,w,h);
const full=check(),cropped=check(tight);
assert.ok(full.allLungsFit&&full.marginFits&&full.belowLungsMm!>90);
assert.ok(cropped.allLungsFit&&!cropped.marginFits&&cropped.belowLungsMm!<8);
assert.ok(!check({...tight,height:0}).open);
assert.ok(check({...tight,y:62}).lungs.every(l=>l.apexCut&&!l.baseCut));
assert.ok(check({...tight,y:0,height:315}).lungs.every(l=>l.baseCut&&!l.apexCut));
assert.ok(check({...tight,x:100,width:250}).lungs.some(l=>l.sideCut));
assert.ok(!check({...tight,x:500}).open);

for(const [yaw,x,y,angle,sidCm] of [[0,85,0,0,180],[-15,-28,24,-7,150],[15,28,-24,7,150]]){
 const moved=poseRegionalMesh(mesh,'Chest',pa.projection,yaw,x,y);
 const next=teachingTarget(pa,moved,w,h,{...s,tubeAngleDeg:angle,sidCm},source).paChest!;
 assert.notDeepEqual(next.field,p.field);
 // Check all vertices independently in the forward detector plane used by the rasterizer.
 for(const [i,l] of next.lungs.entries()){
  const layer=moved.chestLayerNames!.indexOf(i===0?'lung_l':'lung_r'),xs:number[]=[],ys:number[]=[];
  for(let k=0;k<moved.layers.length;k++)if(moved.layers[k]===layer)
   for(let j=k*9;j<k*9+9;j+=3){
    const z=moved.positions[j+2],m=sidCm*10/(sidCm*10-z);
    xs.push(w/2+m*moved.positions[j]);ys.push(h/2-m*(moved.positions[j+1]+z*Math.tan(angle*Math.PI/180)));
   }
  const min=(v:number[])=>v.reduce((a,b)=>Math.min(a,b),Infinity);
  const max=(v:number[])=>v.reduce((a,b)=>Math.max(a,b),-Infinity);
  for(const [a,b] of [[l.field.x,min(xs)],[l.field.x+l.field.width,max(xs)],[l.field.y,min(ys)],[l.field.y+l.field.height,max(ys)]])
   assert.ok(Math.abs(a-b)<1e-8);
 }
 if(x===85)assert.ok(checkPaChestField(next,wide,w,h).lungs.some(l=>l.offReceptor));
}
for(const field of [wide,tight]){
 const result=projectElbow({triangles:[],medial:[0,0,0],lateral:[1,0,0]},{...s,field},pose,{width:w,height:h});
 let last=-1;
 for(let i=0;i<result.fieldMask.length;i++)if(result.fieldMask[i])last=Math.floor(i/w);
 const base=Math.max(...p.lungs.map(l=>l.field.y+l.field.height));
 const physicalBottom=Math.min(h,field.y+field.height);
 // The guide reports the captured detector cell edge. Independently
 // check that the last centre is inside the light field, and the next
 // centre is excluded (unless the receptor ended).
 assert.equal(check(field).belowLungsMm,last+1-base);
 assert.ok(last>=0&&last+.5<physicalBottom);
 if(last+1<h)assert.ok(last+1.5>=physicalBottom);
 else assert.equal(physicalBottom,h);
}
const dummy={triangles:[],medial:[0,0,0] as [number,number,number],lateral:[1,0,0] as [number,number,number]};
const projection=(geometry:ElbowSettings=s,posed=pose)=>projectElbow(dummy,geometry,posed,{width:w,height:h});
const wideExposure=projection(),before=wideExposure.radiograph.slice();
const fitted=projection({...s,field:p.field});
for(let i=0;i<w*h;i++){const x=i%w,y=Math.floor(i/w),inside=x>=16&&x<334&&y>=42&&y<343;assert.equal(fitted.fieldMask[i],Number(inside));if(inside)assert.equal(fitted.lineIntegral[i],wideExposure.lineIntegral[i]);}
const overlap=paScapularOverlap(pose,w,h,s,wideExposure.fieldMask)!;
assert.deepEqual(overlap.sides.map(v=>[v.name,v.projected,v.inField,v.overlap]),[
 ['Left',28718,28718,7260],['Right',30800,30800,7108],
]);
assert.deepEqual(wideExposure.radiograph,before,'Review must not alter measured or rendered radiograph');
assert.equal(overlap.overlay.filter((a,i)=>i%4===3&&a>0).length,14368);
const narrow={...s,field:{x:140,y:90,width:70,height:130}};
const narrower=projection(narrow),limited=paScapularOverlap(pose,w,h,narrow,narrower.fieldMask)!;
assert.deepEqual(limited.sides.map(v=>v.projected),overlap.sides.map(v=>v.projected));
assert.ok(limited.sides.every(v=>v.inField<v.projected));
for(let i=0;i<w*h;i++){
 assert.equal(limited.overlay[4*i+3],narrower.fieldMask[i]?overlap.overlay[4*i+3]:0);
}
const turned=poseRegionalMesh(mesh,'Chest',pa.projection,25,0,0);
const moved={...s,sidCm:150,tubeAngleDeg:7},rotated=projection(moved,turned);
const asymmetric=paScapularOverlap(turned,w,h,moved,rotated.fieldMask)!;
assert.ok(asymmetric.sides[0].overlap<asymmetric.sides[1].overlap*.4);
assert.equal(paScapularOverlap({...pose,chestLayerNames:pose.chestLayerNames?.map(v=>v==='ta2-1143.l'?'unknown':v)},w,h,s,wideExposure.fieldMask),null);
console.log(JSON.stringify({full,cropped,scapularOverlap:overlap.sides,asymmetric:asymmetric.sides}));
console.log(JSON.stringify({full,cropped}));

const firstReview=paReviewField(w,h,false),secondReview=paReviewField(w,h,true);
assert.deepEqual(firstReview,wide);
assert.deepEqual({...secondReview,height:h},firstReview,'Only the lower edge can change');
assert.equal(secondReview.height,PA_REVIEW_LOWER_EDGE_MM);
const teaching=check(secondReview);
assert.ok(teaching.allLungsFit&&teaching.belowLungsMm!>6&&teaching.belowLungsMm!<8);
const beam=(field:typeof wide)=>projectElbow({triangles:[],medial:[0,0,0],lateral:[1,0,0]},{...s,field},pose,{width:w,height:h});
const open=beam(firstReview),learningTight=beam(secondReview);
let retained=0;
 for(let i=0;i<learningTight.fieldMask.length;i++){
  const inside=Math.floor(i/w)+.5<PA_REVIEW_LOWER_EDGE_MM;
  assert.equal(learningTight.fieldMask[i],Number(inside));
  if(inside){assert.equal(learningTight.lineIntegral[i],open.lineIntegral[i]);retained++;}
 }
 assert.ok(retained>0&&retained<w*h);
 console.log('Matched PA learner pair preserves known lung bounds and primary rays; only lower field changes.');
