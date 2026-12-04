/** Confirm that the added source layers are not only a room visual. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {decodeRegionalMesh,poseRegionalMesh,type RegionalRegistration} from '../src/core/regional-mesh';
import {correctLateralReviewContact} from '../src/core/lateral-detector-contact';
import {regionalDetectorCm} from '../src/core/detector-workspace';
import {projectElbow,type ElbowModel,type ElbowSettings} from '../src/core/mesh-elbow';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';
const root=process.argv[2]??'build/radregistry-source-review/forearm-review';
const position=RADIOGRAPHIC_POSITIONS.find(x=>x.id==='chest-lateral-erect')!;
const [width,height]=regionalDetectorCm(position).map(cm=>cm*10);
const names=['ta2-1210.l','ta2-1230.l','ta2-1210.r','ta2-1230.r'];
const model:ElbowModel={triangles:[],medial:[0,0,0],lateral:[1,0,0]};
const settings:ElbowSettings={view:'AP',flexion:0,rotation:0,patientX:0,patientY:0,...position.exposure,field:{x:0,y:0,width,height}};
const restSegments=new Map<string,number[][]>();
const distance=(a:number[],b:number[])=>Math.hypot(...a.map((n,i)=>n-b[i]));
for(const label of ['rest','raised']){
 const registration=JSON.parse(await readFile(join(root,label+'-review.json'),'utf8')) as RegionalRegistration&{binarySha256:string};
 const buffer=await readFile(join(root,label+'-review.bin'));
 assert.equal(createHash('sha256').update(buffer).digest('hex'),registration.binarySha256);
 assert.ok(names.every(n=>registration.bones.includes(n)),'All four bony layers must be registered');
 const mesh={...decodeRegionalMesh(new Uint8Array(buffer).buffer),registration};
 // Check anatomical distances across all three bones of each arm. Include
 // the humerus so a detached but internally rigid forearm cannot pass.
 for(const side of ['l','r']){
  const sample:number[][]=[];
  for(const name of ['1180','1210','1230'].map(n=>'ta2-'+n+'.'+side)){
   const layer=registration.bones.indexOf(name);
   const indices=Array.from(mesh.layers.keys()).filter(i=>mesh.layers[i]===layer);
   assert.ok(indices.length>16);
   for(let i=0;i<indices.length;i+=Math.floor(indices.length/12)){
    const off=indices[i]*9;
    sample.push(Array.from(mesh.positions.subarray(off,off+3)));
   }
  }
  if(label==='rest')restSegments.set(side,sample);
  else{
   const rest=restSegments.get(side)!;
   assert.equal(sample.length,rest.length);
   assert.ok(distance(sample.at(-1)!,rest.at(-1)!)>100,'The forearm must travel with the raised shoulder');
   for(let i=0;i<sample.length;i++)for(let j=0;j<i;j++)
    assert.ok(Math.abs(distance(sample[i],sample[j])-distance(rest[i],rest[j]))<.0002,'Bones must share the same rigid motion');
  }
 }
 const pose=correctLateralReviewContact(poseRegionalMesh(mesh,'Chest',position.projection,0,0,0),
  {detectorWidthMm:width,detectorHeightMm:height}).pose;
 const layers=new Set(names.map(n=>pose.chestLayerNames!.indexOf(n)));
 assert.ok([...layers].every(i=>i>=0&&pose.materialWeights![i]>0));
 const withBones=projectElbow(model,settings,pose,{width,height}).lineIntegral;
 const withoutBones=projectElbow(model,settings,
  {...pose,materialWeights:pose.materialWeights!.map((w,i)=>layers.has(i)?0:w)},{width,height}).lineIntegral;
 const affected=withBones.reduce((n,v,i)=>n+Number(v-withoutBones[i]>.02),0);
 if(label==='rest')assert.ok(affected>100,'Lowered forearms must contribute where in the field');
 else assert.ok(affected<100,'Raised forearms should clear the lateral chest receptor');
 console.log(label,{forearmLayers:layers.size,detectorRaysWithForearmSignal:affected});
}
