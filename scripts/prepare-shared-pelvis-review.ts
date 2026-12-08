// Prepare a private local browser experiment, not an application asset.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {decodeRegionalMesh,poseRegionalMesh,type RegionalRegistration} from '../src/core/regional-mesh';
import {projectElbow,type ElbowSettings} from '../src/core/mesh-elbow';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';
import {fromNativeContours} from './pelvis-source-contours';
import {derivePelvisSkinInterior} from './pelvis-skin-volume';
import {auditPelvisPaths} from './pelvis-path-review';
import {replaceSkinWithSolid,simplifyReviewSurface,surfaceTopology} from './pelvis-shared-candidate';
import {supportSharedPelvis} from './pelvis-review/support';
import {selectOpenPelvis} from './pelvis-source-selection';

const dir=process.env.PELVIS_CANDIDATE_DIR??'scripts/pelvis-review/data',sha=(x:Buffer)=>createHash('sha256').update(x).digest('hex');
const root='public/anatomy/regional/abdomen';
const raw=await readFile(root+'.bin'),registration=JSON.parse(await readFile(root+'.json','utf8')) as RegionalRegistration;
assert.equal(sha(raw),'3ef52a612642317c6080f862a397cf952d31f1bb8a8f463515a6d5633e0eb787','Prepared source hash must match the reviewed Open Anatomy atlas');
const mesh=selectOpenPelvis({...decodeRegionalMesh(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength) as ArrayBuffer),registration});
const derived=derivePelvisSkinInterior(mesh);
const direct=process.argv.includes('--native-contour')?fromNativeContours(mesh):null;
const {positions:surface,errorMm,maxFairingMm}=await simplifyReviewSurface(direct?.surface??derived.surface(),direct?280000:240000,direct?.surface ? .075 : .35,!!direct);
const topology={...surfaceTopology(surface),simplifierErrorMm:errorMm,maxFairingMm};
const candidate=replaceSkinWithSolid(mesh,surface);
console.log('Closed candidate topology',topology);
const w=430,h=350,sidCm=110;
const projection=RADIOGRAPHIC_POSITIONS.find(x=>x.id==='pelvis-ap')!;
const {kVp,mAs,grid}=projection.exposure;
const settings:ElbowSettings={view:'AP',rotation:0,flexion:0,patientX:0,patientY:0,field:{x:0,y:0,width:w,height:h},sidCm,kVp,mAs,tubeAngleDeg:0,detector:{seed:2,grid:!!grid,scatterStrength:.08}};
const trialSummaries=[];
for(const [angle,x,y] of [[0,0,0],[18,0,0],[-35,24,-30],[35,-24,30]]){
 const {pose,liftMm}=supportSharedPelvis(poseRegionalMesh(candidate,'Pelvis','AP',angle,x,y));
 const radians=angle*Math.PI/180,support=pose.positions[2]-candidate.positions[0]*Math.sin(radians)-candidate.positions[2]*Math.cos(radians);
 const resolved=auditPelvisPaths(pose,settings,w,h);
 const reference=auditPelvisPaths(pose,settings,w,h,{ray:(rx,ry,tan,sid)=>derived.ray(rx,ry,tan,sid,angle,support,x,y)});
 const errors:Array<number>=[];
 for(let i=0;i<resolved.envelopeMap.length;i++)if(reference.envelopeMap[i]>5)errors.push(Math.abs(reference.envelopeMap[i]-resolved.envelopeMap[i]));
 errors.sort((a,b)=>a-b);
 const q95=errors[Math.floor(.95*errors.length)],mean=errors.reduce((a,b)=>a+b,0)/errors.length;
 assert.ok(q95<4&&mean<1.5,'4 mm candidate exceeds thickness tolerance at '+angle+'°: p95 '+q95+', mean '+mean);
 assert.equal(resolved.stats.bodyBehindDetectorRays,0);
 assert.ok(resolved.stats.disjointSkinRays>2000&&resolved.stats.unclosedSkinRays<50);
 assert.ok(resolved.stats.boneOutsideBodyRays<40&&resolved.stats.maxBoneOutsideBodyMm<3,'Resolved bone paths must stay inside the body envelope: '+JSON.stringify(resolved.stats));
 const result=projectElbow({triangles:[],medial:[0,0,0],lateral:[1,0,0]},settings,pose,{width:w,height:h});
 const intensityDifference=result.lineIntegral.reduce((sum,v,i)=>sum+Math.abs(v-resolved.lineIntegral[i]),0)/result.lineIntegral.length;
 assert.ok(intensityDifference<.08,'Actual projector must reproduce material-bounded audit');
 const entry={angle,x,y,liftMm,q95,mean,intensityDifference,imageSha256:sha(Buffer.from(result.radiograph)),stats:resolved.stats};
 trialSummaries.push(entry);
 console.log(entry);
}
const pack=Buffer.alloc(16+40*candidate.layers.length);
pack.writeUInt32LE(0x32474d52,0);pack.writeUInt32LE(candidate.layers.length,4);pack.writeUInt32LE(candidate.structures,8);pack.writeUInt32LE(candidate.boneCount,12);
for(let i=0;i<candidate.layers.length;i++){
 const o=16+i*40;pack.writeUInt32LE(candidate.layers[i],o);
 for(let j=0;j<9;j++)pack.writeFloatLE(candidate.positions[9*i+j],o+4+4*j);
}
await mkdir(dir,{recursive:true});
await writeFile(join(dir,'candidate.bin'),pack);
await writeFile(join(dir,'candidate.json'),JSON.stringify({qualified:false,method:direct?'native-contours':'occupancy-grid',contourStats:direct?.contourStats,registration:candidate.registration,sourceSha256:sha(raw),sha256:sha(pack),topology,trialSummaries},null,2)+'\n');
