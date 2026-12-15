import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {loadRegisteredChestCandidate,poseRegionalMesh} from '../src/core/regional-mesh';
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
 for(let i=0;i<result.fieldMask.length;i++)if(result.fieldMask[i])last=Math.floor(i/w)+1;
 const base=Math.max(...p.lungs.map(l=>l.field.y+l.field.height));
 assert.equal(check(field).belowLungsMm,last-base);
}
console.log(JSON.stringify({full,cropped}));

const firstReview=paReviewField(w,h,false),secondReview=paReviewField(w,h,true);
assert.deepEqual(firstReview,wide);
assert.deepEqual({...secondReview,height:h},firstReview,'Only the lower edge can change');
assert.equal(secondReview.height,PA_REVIEW_LOWER_EDGE_MM);
const teaching=check(secondReview);
assert.ok(teaching.allLungsFit&&teaching.belowLungsMm!>6&&teaching.belowLungsMm!<8);
const beam=(field:typeof wide)=>projectElbow({triangles:[],medial:[0,0,0],lateral:[1,0,0]},{...s,field},pose,{width:w,height:h});
const open=beam(firstReview),narrow=beam(secondReview);
assert.deepEqual(narrow.lineIntegral.subarray(0,w*PA_REVIEW_LOWER_EDGE_MM),open.lineIntegral.subarray(0,w*PA_REVIEW_LOWER_EDGE_MM),'Unchanged anatomy and primary rays in retained field');
assert.ok(narrow.fieldMask.slice(w*PA_REVIEW_LOWER_EDGE_MM).every(v=>v===0));
console.log('Matched PA learner pair preserves known lung bounds and primary rays; only lower field changes.');
