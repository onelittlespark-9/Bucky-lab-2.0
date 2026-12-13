import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {loadRegisteredChestCandidate,poseRegionalMesh} from '../src/core/regional-mesh';
import {paScapularOverlap} from '../src/core/pa-scapular-overlap';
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
const dummy={triangles:[],medial:[0,0,0] as [number,number,number],lateral:[1,0,0] as [number,number,number]};
const projection=(geometry:ElbowSettings=s,posed=pose)=>projectElbow(dummy,geometry,posed,{width:w,height:h});
const wideExposure=projection(),before=wideExposure.radiograph.slice();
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
