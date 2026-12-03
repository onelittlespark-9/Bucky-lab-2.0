/** Render an explicitly offline candidate using the same pose, room and exposure functions as the app. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve,sep} from 'node:path';
import {atlasTorsoDisplay,decodeRegionalMesh,poseRegionalMesh,type RegionalRegistration} from '../src/core/regional-mesh';
import {projectElbow,type ElbowSettings} from '../src/core/mesh-elbow';
import {renderRoomSurface} from '../src/core/room-surface-projection';
import {positioningViewport} from '../src/core/detector-workspace';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';

const root='build/radregistry-source-review';
const dir=process.argv[2]??join(root,'lateral-fit-review');
assert.ok(resolve(dir).startsWith(resolve(root)+sep),'Use an offline review output directory');
const meta=JSON.parse(await readFile(join(root,'chest-review/chest.json'),'utf8')) as RegionalRegistration&{binarySha256:string};
const report=JSON.parse(await readFile(join(dir,'lateral-fit.json'),'utf8'));
assert.equal(report.referencePackSha256,meta.binarySha256,'Review/source mismatch');
const sha=(data:Buffer)=>createHash('sha256').update(data).digest('hex');
const names=[...meta.bones,...meta.muscles];
const meshes=await Promise.all((['rest','raised'] as const).map(async label=>{
 const data=await readFile(join(dir,label+'-review.bin'));
 assert.equal(sha(data),report.reviewPackSha256[label],label+' geometry hash mismatch');
 const mesh=decodeRegionalMesh(new Uint8Array(data).buffer);
 assert.equal(mesh.structures,names.length);
 assert.equal(mesh.boneCount,meta.bones.length);
 // Display a wider body context, but do not change the model sent to attenuation.
 return {...mesh,registration:{...meta,displayY:[-340,700] as [number,number]}};
}));
const [rest,raised]=meshes;
const boneAndOrganIndices=meshes.map(mesh=>Array.from(mesh.layers.keys()).filter(t=>names[mesh.layers[t]]!=='skin'));
const [restIndices,raisedIndices]=boneAndOrganIndices;
assert.equal(restIndices.length,raisedIndices.length,'Moving fit changed bone/organ topology');
assert.deepEqual(restIndices.map(t=>rest.layers[t]),raisedIndices.map(t=>raised.layers[t]));
assert.ok(['humeri-only','coupled-girdle',undefined].includes(report.shoulderModel),'Unknown shoulder model');
const moving=new Set(['ta2-1180.l','ta2-1180.r']);
if(report.shoulderModel==='coupled-girdle'){
 for(const id of ['1143','1168'])for(const side of ['l','r'])moving.add('ta2-'+id+'.'+side);
}
const movedByLayer=new Set<string>();
for(let i=0;i<restIndices.length;i++){
 const t=restIndices[i],u=raisedIndices[i],name=names[rest.layers[t]];
 const before=rest.positions.subarray(t*9,t*9+9);
 const after=raised.positions.subarray(u*9,u*9+9);
 if(before.some((v,k)=>v!==after[k])){
  assert.ok(moving.has(name),name+' fixed anatomy moved');
  movedByLayer.add(name);
 }
 if(!moving.has(name))continue;
 const edge=(xyz:Float32Array,start:number,end:number)=>{
  const a=start*3,b=end*3;
  return Math.hypot(xyz[a]-xyz[b],xyz[a+1]-xyz[b+1],xyz[a+2]-xyz[b+2]);
 };
 for(const [a,b] of [[0,1],[1,2],[2,0]])assert.ok(Math.abs(edge(before,a,b)-edge(after,a,b))<.001,name+' is not rigid');
}
assert.deepEqual([...moving].sort(),[...movedByLayer].sort(),'Missing joint motion');
const joints=JSON.parse(await readFile(join(root,'makehuman-fit/fit-report.json'),'utf8')).targetJointsMm as number[][][];
const humeri=['ta2-1180.l','ta2-1180.r'];
const lungs=['lung_l','lung_r'];
const top=[-Infinity,-Infinity];
for(let t=0;t<rest.layers.length;t++){
 const lung=lungs.indexOf(names[rest.layers[t]]);
 if(lung>=0)top[lung]=Math.max(top[lung],rest.positions[t*9+1],rest.positions[t*9+4],rest.positions[t*9+7]);
}
assert.ok(top.every(Number.isFinite),'Missing apical geometry');
const shafts:number[]=[],apices:number[]=[],lungSurfaces:number[]=[];
for(let i=0;i<restIndices.length;i++){
 const t=restIndices[i],name=names[rest.layers[t]],o=t*9,lung=lungs.indexOf(name),humerus=humeri.indexOf(name);
 if(lung>=0){
  lungSurfaces.push(i);
  if(Math.min(rest.positions[o+1],rest.positions[o+4],rest.positions[o+7])>=top[lung]-30)apices.push(i);
 }
 if(humerus>=0){
  const [head,elbow]=joints[humerus],axis=elbow.map((v,i)=>v-head[i]),length=Math.hypot(...axis);
  const along=(i:number)=>axis.reduce((n,v,k)=>n+v*(rest.positions[o+i*3+k]-head[k]+(k===1?1290:0)),0)/length;
  if(Math.min(along(0),along(1),along(2))>=55)shafts.push(i);
 }
}
assert.ok(apices.length&&shafts.length,'Empty overlap masks');
const preset=RADIOGRAPHIC_POSITIONS.find(p=>p.id==='chest-lateral-erect')!;
const w=350,h=430;
const field={x:0,y:0,width:w,height:h};
const cfg:ElbowSettings={view:'AP',flexion:0,rotation:0,patientX:0,patientY:0,kVp:preset.exposure.kVp,
 mAs:preset.exposure.mAs,sidCm:preset.exposure.sidCm,field,detector:{grid:!!preset.exposure.grid,seed:1,scatterStrength:.08,quantumNoise:false}};
const geo={sidMm:preset.exposure.sidCm*10,sourceDistanceMm:preset.exposure.sidCm*10,detectorWidthMm:w,detectorHeightMm:h,tubeAngleDeg:0,
 beam:'horizontal' as const,field:{x:0,y:0,width:100,height:100}};
const viewport=positioningViewport(preset,h);
const dummy={triangles:[],medial:[0,0,0] as [number,number,number],lateral:[1,0,0] as [number,number,number]};
const poses=meshes.map(mesh=>poseRegionalMesh(mesh,'Chest',preset.projection,0,0,0));
const anchors=meshes.map(mesh=>mesh.layers.findIndex(layer=>names[layer]==='ta2-x-vertebra-t7.m')*9+2);
assert.ok(anchors.every(a=>a>=2),'Missing fixed thoracic registration anchor');
// The production contact solver may use an arm when it is down. Match the
// fixed thorax-to-detector distance in this comparison to isolate articulation.
const anchorDepths=poses.map((pose,i)=>pose.positions[anchors[i]]);
const matchedDepth=Math.max(...anchorDepths);
const outputs=[];
for(const [i,mesh] of meshes.entries()){
 const label=i===0?'rest':'raised';
 const pose=poses[i];
 const extraDepth=matchedDepth-anchorDepths[i];
 for(let j=2;j<pose.positions.length;j+=3)pose.positions[j]+=extraDepth;
 assert.ok(Math.abs(pose.positions[anchors[i]]-matchedDepth)<.001);
 const room=renderRoomSurface(atlasTorsoDisplay(pose,mesh.registration,false,.85),geo,viewport.scale*1.5,viewport.offsetYmm+145);
 const exposure=projectElbow(dummy,cfg,pose,{width:w,height:h});
 const pixels=exposure.radiograph.filter((_,index)=>index%4===0);
 assert.ok(room.visible>1000);
 assert.ok(exposure.lineIntegral.filter(v=>v>.1).length>1000);
 await writeFile(join(dir,label+'-room.ppm'),Buffer.concat([
  Buffer.from(`P6\n${room.width} ${room.height}\n255\n`),Buffer.from(room.data.filter((_,index)=>index%4!==3)),
 ]));
 await writeFile(join(dir,label+'-exposure.pgm'),Buffer.concat([Buffer.from(`P5\n${w} ${h}\n255\n`),Buffer.from(pixels)]));
 const depthMask=(indices:number[])=>{
  const positions=Float32Array.from(indices.flatMap(index=>{
   const t=boneAndOrganIndices[i][index];
   return Array.from(pose.positions.subarray(t*9,t*9+9));
  }));
  return renderRoomSurface({positions,colours:new Float32Array(positions.length),kind:'triangles'},geo).depth;
 };
 const apexMask=depthMask(apices),shaftMask=depthMask(shafts),lungMask=depthMask(lungSurfaces);
 const aperturePixels=apexMask.filter(Number.isFinite).length;
 const shaftOverApexPixels=apexMask.filter((z,i)=>Number.isFinite(z)&&Number.isFinite(shaftMask[i])).length;
 // Report a real perspective overlap measure; raw height is not sufficient.
 assert.ok(aperturePixels>25,'Lung-apex mask missing from the exposure');
 const shaftOverLungPixels=lungMask.filter((z,i)=>Number.isFinite(z)&&Number.isFinite(shaftMask[i])).length;
 outputs.push({room,exposure,aperturePixels,shaftOverApexPixels,shaftOverLungPixels});
}
const [before,after]=outputs;
const roomChanges=before.room.depth.filter((v,i)=>v!==after.room.depth[i]).length;
const attenuationChanges=before.exposure.lineIntegral.filter((v,i)=>Math.abs(v-after.exposure.lineIntegral[i])>.05).length;
assert.ok(roomChanges>1000,'Room did not respond to pose');
assert.ok(attenuationChanges>1000,'Exposure did not respond to pose');
const beforeOverlap=before.shaftOverApexPixels,afterOverlap=after.shaftOverApexPixels;
const result={reviewShell:report.reviewShell??'rigged',projectedShaftOverLungPixels:{rest:before.shaftOverLungPixels,raised:after.shaftOverLungPixels},
 projectedShaftOverApexPixels:{rest:beforeOverlap,raised:afterOverlap,apexPixels:after.aperturePixels},
 provisionalScreenPassed:report.provisionalScreenPassed,roomChanges,attenuationChanges,
 matchedDepthMm:matchedDepth,automaticContactShiftMm:Math.abs(anchorDepths[0]-anchorDepths[1]),
 technique:{kVp:cfg.kVp,mAs:cfg.mAs,sidCm:cfg.sidCm,grid:cfg.detector?.grid},releaseEligible:false};
await writeFile(join(dir,'lateral-render-report.json'),JSON.stringify(result,null,2)+'\n');
console.log(result);
