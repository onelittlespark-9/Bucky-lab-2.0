import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {regionalDetectorCm} from '../src/core/detector-workspace';
import {nearestSkinInFootprint} from '../src/core/lateral-detector-contact';
import {projectElbow,type ElbowModel,type ElbowSettings} from '../src/core/mesh-elbow';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';
import {atlasTorsoDisplay,loadRegionalMesh,poseRegionalMesh} from '../src/core/regional-mesh';
import {detectorHousing,roomTabletop} from '../src/core/room-geometry';
import {supportUpperArmAtDetector} from '../src/core/upper-arm-detector-support';

const original=globalThis.fetch;
globalThis.fetch=async url=>new Response(Uint8Array.from(readFileSync('public'+String(url))));
const dummy:ElbowModel={triangles:[],medial:[0,0,0],lateral:[1,0,0]};
const rear=(a:Float32Array)=>a.reduce((m,v,i)=>i%3===2?Math.min(m,v):m,Infinity);
try{
 for(const region of ['Shoulder','Humerus','Forearm'] as const){
  const model=await loadRegionalMesh(region);
  for(const p of RADIOGRAPHIC_POSITIONS.filter(p=>p.region===region)){
   const [width,height]=regionalDetectorCm(p).map(cm=>cm*10);
   const g={detectorWidthMm:width,detectorHeightMm:height,beam:p.beam},housing=detectorHousing(g),table=roomTabletop(g,false);
   for(const [rotation,x,y] of [[0,0,0],[-45,0,0],[45,0,0],[25,-60,70],[-25,60,-70],[40,0,0]]){
    const raw=poseRegionalMesh(model,region,p.projection,rotation,x,y);
    const old=rear(raw.positions),{pose,correctionMm}=supportUpperArmAtDetector(raw);
    if(region==='Forearm'){assert.equal(pose,raw);assert.equal(correctionMm,0);continue;}
    const skin=(v:typeof pose)=>atlasTorsoDisplay(v,model.registration!,false,1).skin!.positions;
    const nearest=nearestSkinInFootprint(skin(raw),housing)?.[2];
    for(const block of [housing,table]){
     const support=nearestSkinInFootprint(skin(pose),block);
     if(support)assert.ok(support[2]>block.centre[2]+block.size[2]/2);
    }
    assert.ok(rear(pose.positions)>=.2499);
    assert.equal(pose.layers,raw.layers);assert.equal(pose.colours,raw.colours);
    if(old>=.25)assert.equal(pose,raw,'Already-clear poses must keep the original buffer');
    if(!rotation&&p.projection==='AP')assert.equal(pose,raw,'Default AP exposures must remain untouched');
    if(old<.25){
     assert.equal(rear(raw.positions),old,'Input posed data must be untouched');
     assert.ok(Math.abs(correctionMm-(.25-old))<1e-5);
     for(let i=0;i<raw.positions.length;i+=3){
      assert.equal(pose.positions[i],raw.positions[i]);
      assert.equal(pose.positions[i+1],raw.positions[i+1]);
      assert.ok(Math.abs(pose.positions[i+2]-raw.positions[i+2]-correctionMm)<1e-4);
     }
    }
    const stress=(p.id==='humerus-lateral'&&!rotation)||(p.projection==='AP'&&rotation===40);
    if(stress){
     assert.ok(nearest!==undefined&&nearest<-20,'Reproduce skin intersection within the finite housing');
     if(p.id==='humerus-lateral')assert.ok(nearest<-95);
     const {kVp,mAs,sidCm,grid}=p.exposure;
     const field={x:Math.round(width*.09),y:Math.round(height*.1),width:Math.round(width*.82),height:Math.round(height*.8)};
     const s:ElbowSettings={view:'AP',rotation,flexion:0,patientX:x,patientY:y,tubeAngleDeg:p.tubeAngleDeg,kVp,mAs,sidCm,detector:{grid:!!grid,seed:5},field};
     const a=projectElbow(dummy,s,raw,{width,height}),b=projectElbow(dummy,s,pose,{width,height});
     assert.deepEqual(a.fieldMask,b.fieldMask);
     assert.ok(b.lineIntegral.filter((v,i)=>Math.abs(v-a.lineIntegral[i])>.12).length>500);
     assert.ok(b.lineIntegral.filter((v)=>v>.15).length>500);
     console.log(p.id,rotation,{old,nearest,correctionMm,skinAfter:nearestSkinInFootprint(skin(pose),housing)?.[2]});
    }
   }
  }
 }
}finally{globalThis.fetch=original;}
