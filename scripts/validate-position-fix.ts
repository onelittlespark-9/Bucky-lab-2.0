import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {POSITION_FIX_CASES,axialDirection,caseAdjustment,clampAdjustment,fixPosition,positionFixImage} from '../src/core/position-fix';
import {loadRegionalMesh,poseRegionalMesh,type RegionalMesh} from '../src/core/regional-mesh';
import type {MeshRegion} from '../src/core/mesh-regions';
import {nearestSkinInFootprint} from '../src/core/lateral-detector-contact';
import {detectorHousing,roomTabletop} from '../src/core/room-geometry';
import {supportMeshOnTable} from '../src/core/mesh-table-support';
import {projectElbow,type ElbowModel} from '../src/core/mesh-elbow';
const original=globalThis.fetch;
globalThis.fetch=async url=>new Response(new Uint8Array(readFileSync('public'+String(url))));
assert.equal(clampAdjustment('rotation',42),35);
assert.equal(clampAdjustment('axial',NaN),0);
const meshes=new Map<string,RegionalMesh>();
try{
 assert.equal(new Set(POSITION_FIX_CASES.map(c=>c.id)).size,9);
 for(const c of POSITION_FIX_CASES){
  const p=fixPosition(c),m=meshes.get(p.region)??await loadRegionalMesh(p.region as MeshRegion,p.projection);
  meshes.set(p.region,m);
  const a=caseAdjustment(c),b=caseAdjustment(c,true);
  assert.deepEqual((Object.keys(a) as (keyof typeof a)[]).filter(k=>a[k]!==b[k]),[c.control]);
  const old=positionFixImage(c,m,a),fixed=positionFixImage(c,m,b);
  const frames=[old,fixed];assert.deepEqual(old.res.fieldMask,fixed.res.fieldMask);
  for(const o of frames){
   if(c.id!=='foot-dp-angle')assert.equal(o.tableSupportMm,0,'Keep the existing start and worked geometry');
   assert.ok(o.res.lineIntegral.filter(v=>v>.10).length>2000);
  }
  let changed=0;for(let i=0;i<old.res.radiograph.length;i+=4)if(Math.abs(old.res.radiograph[i]!-fixed.res.radiograph[i]!)>=8)changed++;
  assert.ok(changed>500,c.id+' must physically change the image');
  if(c.id==='foot-dp-angle'){
   assert.equal(b.angle,p.tubeAngleDeg);
   assert.deepEqual(old.posed.positions,fixed.posed.positions,'Angle must not move the seated foot');
   const landmark=(f:typeof old)=>f.points[0]!.y*f.res.height;
   assert.ok(landmark(fixed)-landmark(old)>8);
   const shifted=positionFixImage(c,m,{...a,axial:Math.trunc(landmark(old)-landmark(fixed))});
   assert.ok(Math.abs(landmark(shifted)-landmark(fixed))<.15);
   const opposite=positionFixImage(c,m,{...a,angle:-b.angle});
   assert.ok(landmark(opposite)<landmark(old));
   const paths=(f:typeof old)=>f.res.lineIntegral.slice(130*f.res.width,195*f.res.width).filter(v=>v>11).length;
   assert.ok(paths(opposite)>paths(fixed)+1000);
   assert.ok(shifted.res.lineIntegral.filter((v,i)=>Math.abs(v-fixed.res.lineIntegral[i]!)>.5).length>1000);
   assert.deepEqual(shifted.res.fieldMask,fixed.res.fieldMask);
   console.log(c.id,'start, worked, translated, opposite marker rows',...[old,fixed,shifted,opposite].map(landmark),'midfoot high paths',...[old,fixed,shifted,opposite].map(paths));
  }
  if(c.exam==='knee-lateral'&&c.id!=='knee-centring'){
   const axis=c.id==='knee-angle'?'y':'x',scale=axis==='y'?old.res.height:old.res.width;
   for(const f of frames)assert.equal(f.points.length,2);
   const split=(f:typeof old)=>Math.abs(f.points[0]![axis]-f.points[1]![axis])*scale;
   assert.ok(split(old)>8&&split(fixed)<1,c.id+' condylar edge alignment');
   if(c.id==='knee-angle')assert.deepEqual(old.posed.positions,fixed.posed.positions,'Tube tilt is not anatomy rotation');
   console.log(c.id,'sampled contour split mm',split(old).toFixed(2),'→',split(fixed).toFixed(2));
  }
  if(c.id==='knee-centring'){
   for(const f of frames)assert.deepEqual(f.points.map(p=>p.label),['Model knee joint region','Exposure field centre']);
   assert.deepEqual(old.points[1],fixed.points[1]);
   const dx=(f:typeof old)=>(f.points[0]!.x-f.points[1]!.x)*f.res.width;
   const dy=(f:typeof old)=>(f.points[0]!.y-f.points[1]!.y)*f.res.height;
   assert.ok(Math.abs(dx(old)-dx(fixed))<1e-6&&Math.abs(dx(fixed))<1);
   assert.ok(dy(old)>70&&Math.abs(dy(fixed))<1);
   const overshoot=positionFixImage(c,m,{...b,axial:75});
   assert.ok(dy(overshoot)<-40);
   for(const f of [...frames,overshoot]){
    const p=f.points[0]!;
    assert.equal(f.res.fieldMask[Math.floor(p.y*f.res.height)*f.res.width+Math.floor(p.x*f.res.width)],1);
   }
   console.log(c.id,'distance down the detector (mm)',dy(old).toFixed(2),'→',dy(fixed).toFixed(2),'→',dy(overshoot).toFixed(2));
  }
  if(c.id==='wrist-rotation'){
   const separation=(f:typeof old)=>{
    assert.deepEqual(f.points.map(p=>p.label),['Model distal radius outline midpoint','Model distal ulna outline midpoint']);
    const [r,u]=f.points;
    assert.equal(r!.y,u!.y);
    for(const p of f.points)assert.equal(f.res.fieldMask[Math.floor(p.y*f.res.height)*f.res.width+Math.floor(p.x*f.res.width)],1);
    return Math.abs(r!.x-u!.x)*f.res.width;
   };
   const wrong=positionFixImage(c,m,{...a,rotation:-23}),part=positionFixImage(c,m,{...a,rotation:-9});
   const clipped=positionFixImage(c,m,{...a,across:75});
   assert.ok(separation(wrong)>separation(old)&&separation(old)>separation(part)&&separation(part)>separation(fixed));
   assert.deepEqual(clipped.points,[]);
   console.log(c.id,'outline midpoint distance mm',[wrong,old,part,fixed].map(f=>separation(f).toFixed(2)));
  }
  if(c.id==='wrist-centring'){
   for(const f of frames)assert.deepEqual(f.points.map(x=>x.label),['Model midcarpal region','Exposure field centre']);
   assert.deepEqual(old.points[1],fixed.points[1]);
   const target=(f:typeof old)=>f.points[1]!;
   const landmark=(f:typeof old)=>f.points[0]!;
   const dx=(f:typeof old)=>(landmark(f).x-target(f).x)*f.res.width;
   const dy=(f:typeof old)=>(landmark(f).y-target(f).y)*f.res.height;
   const distance=(f:typeof old)=>Math.hypot(dx(f),dy(f));
   for(const f of frames)assert.ok(f.res.fieldMask[Math.floor(landmark(f).y*f.res.height)*f.res.width+Math.floor(landmark(f).x*f.res.width)]);
   assert.ok(distance(old)>55&&distance(fixed)<12);
   assert.ok(dy(old)-dy(fixed)>63&&Math.abs(dx(old)-dx(fixed))<1e-4);
   const opposite=positionFixImage(c,m,{...b,axial:-a.axial});
   assert.ok(dy(old)>0&&dy(opposite)<0,'Wrong-direction correction can put the landmark on the opposite side of the beam');
   console.log(c.id,'midcarpal offset mm',distance(old).toFixed(2),'→',distance(fixed).toFixed(2));
  }else if(c.id==='ankle-centring'){
   for(const f of frames)assert.deepEqual(f.points.map(x=>x.label),['Model talus bounds centre','Exposure field centre']);
   assert.deepEqual(old.points[1],fixed.points[1]);
   const offset=(f:typeof old)=>(f.points[0]!.x-f.points[1]!.x)*f.res.width;
   const talus=m.registration!.bones.indexOf('ta2-1448.l');
   assert.ok(talus>=0);
   // Independent projection of the active talus vertices; only the rendered
   // receptor defines positions. No offset is read from the exercise slider.
   const sid=p.exposure.sidCm*10;
   for(const f of frames){
    let min=Infinity,max=-Infinity;
    for(let i=0;i<f.posed.layers.length;i++)if(f.posed.layers[i]===talus){
     for(let j=i*9;j<i*9+9;j+=3){
      const projected=f.res.width/2+f.posed.positions[j]!*sid/(sid-f.posed.positions[j+2]!);
      min=Math.min(min,projected);max=Math.max(max,projected);
     }
    }
    const pt=f.points[0]!,index=Math.floor(pt.y*f.res.height)*f.res.width+Math.floor(pt.x*f.res.width);
    assert.ok(Math.abs((min+max)/2-pt.x*f.res.width)<1e-8);
    assert.ok(min<max&&f.res.fieldMask[index]&&f.res.lineIntegral[index]!>.1);
   }
   const partial=positionFixImage(c,m,{...b,across:30});
   const worse=positionFixImage(c,m,{...b,across:75});
   const over=positionFixImage(c,m,{...b,across:-62});
   assert.ok(offset(worse)>offset(old)&&offset(old)>offset(partial)&&offset(partial)>offset(fixed)&&offset(over)<0);
   assert.ok(offset(old)>55&&Math.abs(offset(fixed))<1);
   assert.deepEqual(partial.points[1],fixed.points[1]);
   assert.deepEqual(over.points[1],fixed.points[1]);
   assert.deepEqual(old.res.fieldMask,over.res.fieldMask);
   const missing=positionFixImage(c,{...m,registration:{...m.registration!,bones:m.registration!.bones.map((name,i)=>i===talus?'unknown':name)}},b);
   assert.deepEqual(missing.points,[],'Do not estimate a talus landmark from unknown anatomy');
   console.log(c.id,'talar horizontal offset mm',offset(old).toFixed(2),'→',offset(fixed).toFixed(2),'overcorrected',offset(over).toFixed(2));
  }else if(c.id==='ankle-lateral-heel'){
   const labels=['Calcaneus','Fifth-metatarsal base'];
   assert.deepEqual(old.coverage?.map(x=>x.label),labels);
   assert.deepEqual(fixed.coverage?.map(x=>x.outsideMm),[0,0]);
   assert.ok(old.coverage?.every(x=>x.outsideMm>25));
   assert.equal(old.points.length,2);
   assert.equal(fixed.points.length,2);
   assert.ok(old.points.every((v,i)=>v.x===fixed.points[i].x&&v.y-fixed.points[i].y>.27));
   const partial=positionFixImage(c,m,{...a,axial:a.axial+10});
   assert.ok(partial.coverage?.every((x,i)=>x.outsideMm<old.coverage![i].outsideMm-9));
   const wrong=positionFixImage(c,m,{...a,axial:a.axial-8});
   assert.ok(wrong.coverage?.every((x,i)=>x.outsideMm>old.coverage![i].outsideMm+7));
   const lastRows=(image:typeof old)=>image.res.lineIntegral.subarray(195*image.res.width,220*image.res.width);
   assert.ok(lastRows(old).some((v,i)=>v-lastRows(fixed)[i]>.1),'Wrong centring moves actual bone signal into the lower field boundary');
   console.log(c.id,old.coverage,'→',fixed.coverage);
  }else if(c.exam!=='knee-lateral'&&c.id!=='wrist-rotation'&&c.id!=='foot-dp-angle'){
   assert.deepEqual(old.points,[]);
   assert.deepEqual(fixed.points,[]);
  }
  if(c.id==='ankle-rotation'){
   const first=old.ankleOverlap!,worked=fixed.ankleOverlap!;
   const moreOverlap=positionFixImage(c,m,{...a,rotation:a.rotation-2}).ankleOverlap!;
   const lessOverlap=positionFixImage(c,m,{...a,rotation:a.rotation+2}).ankleOverlap!;
   assert.ok(moreOverlap.mm>first.mm && first.mm>lessOverlap.mm && lessOverlap.mm>worked.mm);
   assert.ok(Math.abs(first.mm-10.62)<.03&&Math.abs(worked.mm-5.17)<.03);
   // The workout starts 1° from the native AP; exact AP uses the same
   // geometry as Mortise with relative rotation -15, no ankle bend.
   const ap=poseRegionalMesh(m,'Ankle','AP',0,0,0);
   assert.deepEqual(positionFixImage(c,m,{...b,rotation:-15}).posed.positions,ap.positions);
   for(const [f,o] of [[old,first],[fixed,worked]] as const){
    const y=Math.floor(o.y*f.res.height);
    for(const x of [o.left,o.right])assert.ok(f.res.fieldMask[y*f.res.width+Math.floor(x*f.res.width)]);
   }
   assert.equal(positionFixImage(c,m,{...b,across:75}).ankleOverlap,undefined,'Clipped anatomy cannot report complete overlap');
   console.log(c.id,'projected distal tibia–fibula overlap mm',moreOverlap.mm.toFixed(2),first.mm.toFixed(2),lessOverlap.mm.toFixed(2),worked.mm.toFixed(2));
  }else assert.ok(frames.every(f=>!f.ankleOverlap),'Do not label other cases as ankle rotation');
  if(c.control==='across'||c.control==='axial'){
   const k=c.control==='across'?0:1,d=(a[c.control]-b[c.control])*(k===1?axialDirection(p.region):1);
   assert.ok(old.posed.positions.every((n,i)=>Math.abs((n-fixed.posed.positions[i]!)-(i%3===k?d:0))<.00015));
  }
  console.log(c.id,changed,'changed detector samples');
 }
 // Reproduce poses available in the lesson that the live Radiography
 // table already corrects. Check finite contact separately from the DRR.
 for(const [id,rotation,axial,flexion] of [['knee-rotation',30,-75,25],['wrist-centring',-32,-75,0]] as const){
  const c=POSITION_FIX_CASES.find(x=>x.id===id)!,p=fixPosition(c),m=meshes.get(p.region)!;
  const a={...caseAdjustment(c),rotation,axial},hinge=m.registration?.hinge,y=axial*axialDirection(p.region);
  const input=poseRegionalMesh(m,p.region as MeshRegion,p.projection,a.rotation,a.across,y,flexion,hinge?.distalLayers,hinge?.pivot,hinge?.axis,hinge?.distalDirection);
  const frame=positionFixImage(c,m,a),{width:w,height:h}=frame.res;
  const g={beam:p.beam,detectorWidthMm:w,detectorHeightMm:h};
  const boxes=[detectorHousing(g),roomTabletop(g,false)];
  const gap=(pose:typeof input)=>Math.min(...boxes.map(b=>(nearestSkinInFootprint(pose.positions,b)?.[2]??Infinity)-(b.centre[2]+b.size[2]/2)));
  const before=gap(input),after=gap(frame.posed);
  assert.ok(before<-4.8,'Problem must reproduce at an available adjustment');
  assert.ok(Math.abs(after-.25)<.001,`${id}: rehearsal still intersects the equipment: ${after.toFixed(3)} mm`);
  const room=supportMeshOnTable(input,g);
  assert.equal(frame.tableSupportMm,room.correctionMm);
  assert.deepEqual(frame.posed.positions,room.pose.positions,'Use the actual Radiography room pose without x/y or joint changes');
  const dummy:ElbowModel={triangles:[],medial:[0,0,0],lateral:[1,0,0]};
  const settings={view:'AP' as const,rotation,flexion,patientX:a.across,patientY:y,tubeAngleDeg:a.angle,sidCm:p.exposure.sidCm,kVp:p.exposure.kVp,mAs:p.exposure.mAs,
   detector:{grid:!!p.exposure.grid,seed:73,quantumNoise:false,scatterStrength:.08},field:{x:Math.round(w*.12),y:Math.round(h*.08),width:Math.round(w*.76),height:Math.round(h*.84)}};
  const untouched=projectElbow(dummy,settings,input,{width:w,height:h}),matched=projectElbow(dummy,settings,room.pose,{width:w,height:h});
  assert.deepEqual(frame.res.fieldMask,untouched.fieldMask);
  assert.deepEqual(frame.res.lineIntegral,matched.lineIntegral);
  const changed=frame.res.lineIntegral.filter((v,i)=>Math.abs(v-untouched.lineIntegral[i]!)>.01).length;
  assert.ok(changed>200);
  console.log(id,'unseated to supported clearance mm',before.toFixed(3),'→',after.toFixed(3),'correction',room.correctionMm.toFixed(3),'changed primary paths',changed);
 }
}finally{globalThis.fetch=original;}
