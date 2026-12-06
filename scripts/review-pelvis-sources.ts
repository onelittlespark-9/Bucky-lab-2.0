// Offline source comparison only. This does not alter any routed X-ray model.
// Run on prepared assets: node --import tsx scripts/review-pelvis-sources.ts <output-dir>
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {decodeRegionalMesh,poseRegionalMesh,withRegionalEnvelope,type RegionalMesh,type RegionalRegistration} from '../src/core/regional-mesh';
import {projectElbow,type ElbowModel,type ElbowSettings} from '../src/core/mesh-elbow';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';
import {regionalDetectorCm} from '../src/core/detector-workspace';
import {densityMesh} from '../src/core/abdomen-density';
import {derivePelvisSkinInterior} from './pelvis-skin-volume';
import {auditPelvisPaths} from './pelvis-path-review';

const output=process.argv[2];
assert.ok(output,'Pass an output directory for the unqualified PGM previews');
await mkdir(output,{recursive:true});
const p=RADIOGRAPHIC_POSITIONS.find(p=>p.id==='pelvis-ap')!;
const [width,height]=regionalDetectorCm(p).map(v=>v*10);
const arrayBuffer=(b:Buffer)=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength) as ArrayBuffer;
const sha=(b:Buffer)=>createHash('sha256').update(b).digest('hex');
async function packed(slug:string){
 const root='public/anatomy/regional/'+slug;
 const bytes=await readFile(root+'.bin');
 const registration=JSON.parse(await readFile(root+'.json','utf8')) as RegionalRegistration;
 return {model:{...decodeRegionalMesh(arrayBuffer(bytes)),registration},sha256:sha(bytes)};
}
const native=await packed('pelvis'),open=await packed('abdomen');
assert.match(open.model.registration.source??'',/^Open Anatomy 3D \/ BodyParts3D/);
assert.equal(open.model.registration.licence,'CC BY 4.0');
const names=[...open.model.registration.bones,...open.model.registration.muscles];
const bones=['spine_lumbar','pelvis','femur_l','femur_r'];
const tissue=['skin','bladder','colon','small_intestine','abdominal_muscles','back_muscles_l','back_muscles_r'];
const selected=[...bones,...tissue].map(name=>names.indexOf(name));
assert.ok(selected.every(v=>v>=0));
const pos:number[]=[],layerIds:number[]=[];
for(let i=0;i<open.model.layers.length;i++){
 const layer=selected.indexOf(open.model.layers[i]);
 if(layer<0)continue;
 // The parent pack uses a centre of y=1065 mm in this atlas. Translate all
 // selected anatomy together to the candidate pelvic centre, y=930 mm.
 for(let j=0;j<9;j++)pos.push(open.model.positions[i*9+j]+(j%3===1?135:0));
 layerIds.push(layer);
}
const openPelvis:RegionalMesh={
 positions:Float32Array.from(pos),layers:Uint16Array.from(layerIds),structures:selected.length,boneCount:bones.length,
 registration:{region:'Pelvis',bones,muscles:tissue,materials:selected.map(i=>open.model.registration.materials![i])},
};
const raw='public/anatomy/registered-pelvis/';
const metadata=JSON.parse(await readFile(raw+'source.json','utf8'));
const sourceBytes=await readFile(raw+'density.bin');
assert.equal(sha(sourceBytes),metadata.sha256);
const clipped=Object.entries(metadata.landmarks as Record<string,{z0:number}>).filter(([,bounds])=>bounds.z0===metadata.sourceBounds.z0).map(([name])=>name);
assert.ok(['hip_left','hip_right','femur_left','femur_right'].every(name=>clipped.includes(name)));
const current=densityMesh({...metadata,region:'Pelvis',hu:new Int16Array(arrayBuffer(sourceBytes))});
const dummy:ElbowModel={triangles:[],medial:[0,0,0],lateral:[1,0,0]};
const settings:ElbowSettings={view:'AP',rotation:0,flexion:0,patientX:0,patientY:0,kVp:p.exposure.kVp,mAs:p.exposure.mAs,sidCm:p.exposure.sidCm,tubeAngleDeg:p.tubeAngleDeg,field:{x:0,y:0,width,height},detector:{grid:!!p.exposure.grid,seed:2,scatterStrength:.08}};
const summaries:unknown[]=[],pathAudit:unknown[]=[];
const derived=process.argv.includes('--audit-paths')?derivePelvisSkinInterior(openPelvis):null;
for(const [source,model] of [['current',current],['native-atlas',withRegionalEnvelope(native.model)],['open-atlas',openPelvis]] as const){
 const trials=[[0,0,0],[18,0,0]];
 if(source==='open-atlas'&&derived)trials.push([-35,24,-30],[35,-24,30]);
 for(const [angle,shiftX,shiftY] of trials){
  const posed=poseRegionalMesh(model,'Pelvis','AP',angle,shiftX,shiftY);
  const img=projectElbow(dummy,settings,posed,{width,height});
  const label=shiftX||shiftY?angle+'-translated':String(angle);
  const file=source+'-'+label+'.pgm';
  const bytes=Buffer.concat([Buffer.from('P5\n'+width+' '+height+'\n255\n'),Buffer.from(img.radiograph.filter((_,i)=>i%4===0))]);
  await writeFile(join(output,file),bytes);
  summaries.push({source,angle,shiftX,shiftY,file,sha256:sha(bytes),attenuatingPixels:img.lineIntegral.filter(v=>v>.05).length});
  if(source==='open-atlas'&&derived)for(const method of ['surface','filled-interior','supported-interior'] as const){
   if(method==='supported-interior'&&!shiftX&&!shiftY)continue;
   let supportLiftMm=0,trialPose=posed;
   if(method==='supported-interior'){
    // Compare one physical support change. Move every layer together;
    // neither the detector nor the displayed skeleton is adjusted separately.
    let posterior=Infinity;
    for(let i=0;i<posed.layers.length;i++)if(posed.layers[i]===bones.length)
     for(let axis=2;axis<9;axis+=3)posterior=Math.min(posterior,posed.positions[i*9+axis]);
    supportLiftMm=Math.max(0,8-posterior);
    const positions=posed.positions.slice();
    for(let i=2;i<positions.length;i+=3)positions[i]+=supportLiftMm;
    trialPose={...posed,positions};
   }
   const radians=angle*Math.PI/180,support=trialPose.positions[2]-openPelvis.positions[0]*Math.sin(radians)-openPelvis.positions[2]*Math.cos(radians);
   const filled=method==='surface'?undefined:{ray:(dx:number,dy:number,tan:number,sid:number)=>derived.ray(dx,dy,tan,sid,angle,support,shiftX,shiftY)};
   const {stats,byLayer,validatedGap,radiograph,envelopeMap,lineIntegral}=auditPelvisPaths(trialPose,settings,width,height,filled);
   const boundedFile='open-'+method+'-'+label+'.pgm';
   const bounded=Buffer.concat([Buffer.from('P5\n'+width+' '+height+'\n255\n'),Buffer.from(radiograph.filter((_,i)=>i%4===0))]);
   await writeFile(join(output,boundedFile),bounded);
   let sum=0,maximum=0,common=0;
   for(let i=0;i<img.lineIntegral.length;i++)if(envelopeMap[i]>1){
    const delta=Math.abs(img.lineIntegral[i]-lineIntegral[i]);sum+=delta;maximum=Math.max(maximum,delta);common++;
   }
   if(!shiftX&&!shiftY&&method==='surface')assert.ok(stats.boneOutsideBodyRays/stats.boneRays>.99&&stats.skinSignedMismatch===0,'The pinned raw skin should remain thin tissue, not a solid envelope');
   if(!shiftX&&!shiftY&&method==='filled-interior'){
    assert.equal(stats.boneOutsideBodyRays,0,'Enclosed skin sections must contain the closed bone paths in nominal configurations');
    assert.equal(stats.bodyBehindDetectorRays,0,'Nominal research positions must remain in front of the receptor');
    assert.ok(stats.disjointSkinRays>1000,'The derived interior must not fill gaps between separated body parts');
   }
   if(method==='supported-interior')assert.equal(stats.bodyBehindDetectorRays,0,'Whole-profile support must keep derived ray paths in front of the detector');
   pathAudit.push({method,angle,shiftX,shiftY,supportLiftMm,file:boundedFile,sha256:sha(bounded),stats,byLayer:Object.fromEntries([...bones,...tissue].map((name,i)=>[name,byLayer[i]])),validatedGap,primaryDifference:{mean:sum/common,maximum,common}});
  }
 }
}
await writeFile(join(output,'review.json'),JSON.stringify({qualification:'offline unqualified, not clinical images',sourceHashes:{current:metadata.sha256,nativeAtlas:native.sha256,openAtlas:open.sha256},clipped,detectorMm:[width,height],technique:p.exposure,summaries,pathAudit},null,2)+'\n');
