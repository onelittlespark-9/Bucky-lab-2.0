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
assert.deepEqual(rest.layers,raised.layers);
const moving=new Set(['skin','ta2-1180.l','ta2-1180.r']);
let moved=0;
for(let t=0;t<rest.layers.length;t++){
 const name=names[rest.layers[t]];
 for(let k=0;k<9;k++){
  const i=t*9+k;
  if(rest.positions[i]!==raised.positions[i]){
   assert.ok(moving.has(name),name+' fixed anatomy moved');
   moved++;
  }
 }
}
assert.ok(moved>10_000,'Missing pose change');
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
const anchor=rest.layers.findIndex(layer=>names[layer]==='ta2-x-vertebra-t7.m')*9+2;
assert.ok(anchor>=2,'Missing fixed thoracic registration anchor');
// The production contact solver may use an arm when it is down. Match the
// fixed thorax-to-detector distance in this comparison to isolate articulation.
const anchorDepths=poses.map(pose=>pose.positions[anchor]);
const matchedDepth=Math.max(...anchorDepths);
const outputs=[];
for(const [i,mesh] of meshes.entries()){
 const label=i===0?'rest':'raised';
 const pose=poses[i];
 const extraDepth=matchedDepth-anchorDepths[i];
 for(let j=2;j<pose.positions.length;j+=3)pose.positions[j]+=extraDepth;
 assert.ok(Math.abs(pose.positions[anchor]-matchedDepth)<.001);
 const room=renderRoomSurface(atlasTorsoDisplay(pose,mesh.registration,false,.85),geo,viewport.scale*1.5,viewport.offsetYmm+145);
 const exposure=projectElbow(dummy,cfg,pose,{width:w,height:h});
 const pixels=exposure.radiograph.filter((_,index)=>index%4===0);
 assert.ok(room.visible>1000);
 assert.ok(exposure.lineIntegral.filter(v=>v>.1).length>1000);
 await writeFile(join(dir,label+'-room.ppm'),Buffer.concat([
  Buffer.from(`P6\n${room.width} ${room.height}\n255\n`),Buffer.from(room.data.filter((_,index)=>index%4!==3)),
 ]));
 await writeFile(join(dir,label+'-exposure.pgm'),Buffer.concat([Buffer.from(`P5\n${w} ${h}\n255\n`),Buffer.from(pixels)]));
 outputs.push({room,exposure});
}
const [before,after]=outputs;
const roomChanges=before.room.depth.filter((v,i)=>v!==after.room.depth[i]).length;
const attenuationChanges=before.exposure.lineIntegral.filter((v,i)=>Math.abs(v-after.exposure.lineIntegral[i])>.05).length;
assert.ok(roomChanges>1000,'Room did not respond to pose');
assert.ok(attenuationChanges>1000,'Exposure did not respond to pose');
const result={provisionalScreenPassed:report.provisionalScreenPassed,roomChanges,attenuationChanges,
 matchedDepthMm:matchedDepth,automaticContactShiftMm:Math.abs(anchorDepths[0]-anchorDepths[1]),
 technique:{kVp:cfg.kVp,mAs:cfg.mAs,sidCm:cfg.sidCm,grid:cfg.detector?.grid},releaseEligible:false};
await writeFile(join(dir,'lateral-render-report.json'),JSON.stringify(result,null,2)+'\n');
console.log(result);
