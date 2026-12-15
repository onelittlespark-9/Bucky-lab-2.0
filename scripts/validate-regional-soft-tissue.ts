import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {decodeRegionalMesh,withRegionalEnvelope,poseRegionalMesh,atlasTorsoDisplay,type RegionalRegistration} from '../src/core/regional-mesh';
import {decodePackedElbow,poseElbowWithEnvelope,elbowEnvelopeDisplay,projectElbow,type ElbowSettings} from '../src/core/mesh-elbow';
import {MESH_REGIONS,meshSlug} from '../src/core/mesh-regions';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';
import {regionalDetectorCm} from '../src/core/detector-workspace';
import {regionalRay,chestSpectrum} from '../src/core/chest-physics';
import {BoxGeometry} from 'three';
import {buildSoftTissueEnvelope} from '../src/core/soft-tissue-envelope';
const box=new BoxGeometry(12,18,15).toNonIndexed().getAttribute('position').array;
const boxes=Float32Array.from([...box,...Array.from(box,(v,i)=>i%3===0?v+40:v)]);
const hull=buildSoftTissueEnvelope(boxes,Uint16Array.from({length:boxes.length/9},(_,i)=>i<box.length/9?0:1),3);
const hullEdges=new Map<string,number>();
for(let i=0;i<hull.length;i+=9){
 const vertices=[0,3,6].map(j=>hull.slice(i+j,i+j+3).join(','));
 assert.equal(new Set(vertices).size,3,'smoothing must not collapse a face');
 for(let j=0;j<3;j++){
  const key=[vertices[j],vertices[(j+1)%3]].sort().join(':');
  hullEdges.set(key,(hullEdges.get(key)??0)+1);
 }
 assert.ok(Array.from(hull.slice(i,i+9)).every((v,j)=>j%3!==0||v<16||v>24),'soft-tissue smoothing must not bridge a separated anatomical gap');
}
assert.ok([...hullEdges.values()].every(n=>n===2),'shared smoothing must keep both envelopes closed');
const dummy={triangles:[],medial:[0,0,0] as [number,number,number],lateral:[1,0,0] as [number,number,number]};
const spec=chestSpectrum(60);
assert.ok(regionalRay(40,0,20,0,spec)>regionalRay(40,0,0,0,spec));
assert.ok(regionalRay(40,15,20,3,spec)>regionalRay(40,0,20,0,spec));
assert.ok(regionalRay(40,15,20,3,chestSpectrum(52))>regionalRay(40,15,20,3,chestSpectrum(80)));
let count=0;
for(const region of MESH_REGIONS){
 if(region==='Chest'||region==='Abdomen')continue;
 const b=await readFile('public/anatomy/regional/'+meshSlug(region)+'.bin'),registration=JSON.parse(await readFile('public/anatomy/regional/'+meshSlug(region)+'.json','utf8')) as RegionalRegistration;
 const mesh=withRegionalEnvelope({...decodeRegionalMesh(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength) as ArrayBuffer),registration});
 assert.ok(mesh.registration?.materials?.includes('envelope'));
 if(region==='Facial bones'){
  const neutral=poseRegionalMesh(mesh,region,'Occipito-mental',0,0,0,0,[],undefined,undefined,undefined,0);
  const extended=poseRegionalMesh(mesh,region,'Occipito-mental',0,0,0,0,[],undefined,undefined,undefined,45);
  const sourceX=mesh.positions[0],seenX=neutral.positions[0];
  assert.ok(Math.abs(seenX+sourceX)<.01,'facial OM must face the receptor; not an AP pose');
  const shoulderIndependentX=extended.positions[0];
  assert.ok(Math.abs(shoulderIndependentX-seenX)<.01,'sagittal extension must not turn the head sideways');
  const span=(q:typeof neutral)=>Math.hypot(...[0,1,2].map(k=>q.positions[k]-q.positions[k+3]));
  assert.ok(Math.abs(span(neutral)-span(extended))<.02,'head extension must preserve source triangle lengths');
  assert.ok(neutral.positions.some((v,i)=>i%3===1&&Math.abs(v-extended.positions[i])>20),'head extension must move the same displayed anatomy');
  const settings:ElbowSettings={view:'AP',rotation:0,flexion:0,patientX:0,patientY:0,kVp:63,mAs:16,sidCm:110,field:{x:20,y:20,width:140,height:200}};
  const a=projectElbow(dummy,settings,neutral,{width:180,height:240}),b=projectElbow(dummy,settings,extended,{width:180,height:240});
  assert.deepEqual(a.fieldMask,b.fieldMask,'head extension must leave the field fixed');
  assert.ok(a.lineIntegral.filter((v,i)=>Math.abs(v-b.lineIntegral[i])>.2).length>100,'head extension must change the exposure');
  console.log('Facial bones: posterior-to-anterior setup, shared head pitch and stable collimation passed');
 }
 // Verify that the source-density routing changes never freeze the existing
 // hinge-capable limbs. Both displayed triangles and projected attenuation
 // must follow the same flexion, while individual bone geometry stays rigid.
 const hinge=mesh.registration?.hinge;
 if(hinge){
  const neutral=poseRegionalMesh(mesh,region,'AP',0,0,0,0,hinge.distalLayers,hinge.pivot,hinge.axis,hinge.distalDirection);
  const flexed=poseRegionalMesh(mesh,region,'AP',0,0,0,25,hinge.distalLayers,hinge.pivot,hinge.axis,hinge.distalDirection);
  const distal=new Set(hinge.distalLayers),prox=neutral.layers.findIndex(l=>l<mesh.boneCount&&!distal.has(l)),dist=neutral.layers.findIndex(l=>l<mesh.boneCount&&distal.has(l));
  assert.ok(prox>=0&&dist>=0,region+' requires proximal and distal bones');
  const relative=(p:typeof neutral)=>[0,1,2].map(k=>p.positions[dist*9+k]-p.positions[prox*9+k]);
  assert.ok(relative(neutral).some((v,k)=>Math.abs(v-relative(flexed)[k])>.1),region+' joint flexion must move distal anatomy relative to proximal anatomy');
  const length=(p:typeof neutral,i:number)=>Math.hypot(...[0,1,2].map(k=>p.positions[i*9+k]-p.positions[i*9+3+k]));
  assert.ok(Math.abs(length(neutral,dist)-length(flexed,dist))<.02,region+' distal bone must remain rigid');
  const cfg:ElbowSettings={view:'AP',flexion:0,rotation:0,patientX:0,patientY:0,kVp:63,mAs:4,sidCm:110,field:{x:0,y:0,width:180,height:240}};
  const a=projectElbow(dummy,cfg,neutral,{width:180,height:240}),b=projectElbow(dummy,cfg,flexed,{width:180,height:240});
  assert.ok(a.lineIntegral.some((v,i)=>Math.abs(v-b.lineIntegral[i])>.01),region+' exposure must respond to flexion');
  console.log(region+' hinge and shared attenuation regression passed');
 }
 for(const p of RADIOGRAPHIC_POSITIONS.filter(p=>p.region===region)){
  const h=mesh.registration?.hinge,pose=poseRegionalMesh(mesh,region,p.projection,0,0,0,region==='Knee'&&/lateral/i.test(p.projection)?25:0,h?.distalLayers,h?.pivot,h?.axis,h?.distalDirection,p.pose.headExtension),[w,height]=regionalDetectorCm(p).map(v=>v*10);
  const display=atlasTorsoDisplay(pose,mesh.registration!,true,.8);
  assert.ok(display.skin.positions.length>0,p.id+' missing visible soft tissue');
  const settings:ElbowSettings={view:'AP',flexion:0,rotation:0,patientX:0,patientY:0,kVp:p.exposure.kVp,mAs:p.exposure.mAs,sidCm:p.exposure.sidCm,tubeAngleDeg:p.tubeAngleDeg,field:{x:0,y:0,width:w,height}};
  const output=projectElbow(dummy,settings,pose,{width:w,height});
  assert.ok(output.lineIntegral.some(v=>v>.15),p.id+' blank material projection');
  const mask=new Uint8Array(w*height);
  // Prove non-zero attenuation beyond the bone-only silhouette.
  const bp:number[]=[],bl:number[]=[];
  for(let i=0;i<pose.layers.length;i++)if(pose.layers[i]<mesh.boneCount){bp.push(...pose.positions.subarray(i*9,i*9+9));bl.push(pose.layers[i]);}
  const bones=projectElbow(dummy,settings,{positions:new Float32Array(bp),colours:new Float32Array(bp.length),layers:new Uint16Array(bl),boneOnly:true},{width:w,height});
  let soft=0;for(let i=0;i<mask.length;i++)if(bones.lineIntegral[i]<.001&&output.lineIntegral[i]>.05)soft++;
  assert.ok(soft>10,p.id+' lacks measurable soft-tissue-only pixels');
  console.log(p.id+': '+soft+' soft-tissue-only pixels');count++;
 }
}
const bytes=await readFile('public/anatomy/regional/elbow-left.bin'),elbow=decodePackedElbow(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength) as ArrayBuffer);
for(const view of ['AP','Lateral'] as const){
 const settings:ElbowSettings={view,flexion:view==='Lateral'?90:0,rotation:0,patientX:0,patientY:0,kVp:57,mAs:3,sidCm:110,field:{x:0,y:0,width:300,height:240}};
 const posed=poseElbowWithEnvelope(elbow,settings);
 assert.ok(posed.regionalEnvelopeLayer!==undefined);
 const result=projectElbow(elbow,settings,posed);assert.ok(result.lineIntegral.some(v=>v>.15));
 const display=elbowEnvelopeDisplay(posed,.8);assert.ok(display.skin.positions.length>0);
 const bp:number[]=[],bl:number[]=[];for(let i=0;i<posed.layers.length;i++)if(posed.layers[i]<3){bp.push(...posed.positions.subarray(i*9,i*9+9));bl.push(posed.layers[i]);}
 const bones=projectElbow(elbow,settings,{positions:new Float32Array(bp),colours:new Float32Array(bp.length),layers:new Uint16Array(bl),boneOnly:true});
 assert.ok(result.lineIntegral.filter((v,i)=>v>.05&&bones.lineIntegral[i]<.001).length>10,view+' lacks elbow soft tissue');count++;
}
assert.equal(count,RADIOGRAPHIC_POSITIONS.filter(p=>p.region!=='Chest'&&p.region!=='Abdomen').length);
console.log('Validated '+count+' non-torso projections with shared synthetic outer soft tissue.');
await import('./validate-elbow-detector-clearance');
await import('./validate-elbow-shared-skin');
