import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {decodeRegionalMesh,withRegionalEnvelope,poseRegionalMesh,atlasTorsoDisplay,type RegionalRegistration} from '../src/core/regional-mesh';
import {decodePackedElbow,poseElbowWithEnvelope,elbowEnvelopeDisplay,projectElbow,type ElbowSettings} from '../src/core/mesh-elbow';
import {MESH_REGIONS,meshSlug} from '../src/core/mesh-regions';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';
import {regionalDetectorCm} from '../src/core/detector-workspace';
import {regionalRay,chestSpectrum} from '../src/core/chest-physics';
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
 for(const p of RADIOGRAPHIC_POSITIONS.filter(p=>p.region===region)){
  const h=mesh.registration?.hinge,pose=poseRegionalMesh(mesh,region,p.projection,0,0,0,region==='Knee'&&/lateral/i.test(p.projection)?25:0,h?.distalLayers,h?.pivot,h?.axis,h?.distalDirection),[w,height]=regionalDetectorCm(p).map(v=>v*10);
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
