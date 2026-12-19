import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {lateralFootBounds} from '../src/core/lateral-foot-coverage';
import {sampledProjectionCoverage} from '../src/core/detector-aperture';
import {poseRegionalMesh,decodeRegionalMesh,withRegionalEnvelope} from '../src/core/regional-mesh';
import {seatFootOnTable} from '../src/core/mesh-table-support';
import {teachingTarget,critiqueExposure} from '../src/core/manual-exposure';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';
import {projectElbow,type ElbowSettings,type ElbowModel} from '../src/core/mesh-elbow';
const root='public/anatomy/regional/foot',width=240,height=300,detector={width,height};
const registration=JSON.parse(readFileSync(root+'.json','utf8'));
const mesh=withRegionalEnvelope({...decodeRegionalMesh(Uint8Array.from(readFileSync(root+'.bin')).buffer),registration});
const exam=RADIOGRAPHIC_POSITIONS.find(p=>p.id==='foot-lateral')!;
const dummy:ElbowModel={triangles:[],medial:[0,0,0],lateral:[0,0,0]};
const full={x:0,y:0,width,height};
for(const [x,y,r,angle,sidCm] of [[0,0,0,0,110],[0,-30,0,0,110],[0,30,0,0,110],[20,-15,-12,13,125]]){
 const pose=seatFootOnTable(poseRegionalMesh(mesh,'Foot','Lateral',r,x,y),{beam:'vertical',detectorWidthMm:width,detectorHeightMm:height}).pose;
 const bands=lateralFootBounds(pose,width,height,sidCm,angle);
 assert.ok(bands);
 assert.equal(lateralFootBounds({...pose,footBoneNames:pose.footBoneNames?.map(n=>n.includes('middle-phalanx-of-little')?'missing':n)},width,height,sidCm,angle),null);
 for(const [region,test] of [['heel',/^ta2-1468[.]l$/],['toes',/phalanx-of.*-toe[.]l$/]] as const){
  const xs=[],ys=[],sid=sidCm*10,fy=-sid*Math.tan(angle*Math.PI/180);
  for(let t=0;t<pose.layers.length;t++){
   if(!test.test(registration.bones[pose.layers[t]]??''))continue;
   for(let i=t*9;i<t*9+9;i+=3){
    const magnification=sid/(sid-pose.positions[i+2]);
    xs.push(width/2+pose.positions[i]*magnification);
    ys.push(height/2-(fy+(pose.positions[i+1]-fy)*magnification));
   }
  }
  const b=bands[region];
  for(const [a,expected] of [[b.x,Math.min(...xs)],[b.x+b.width,Math.max(...xs)],[b.y,Math.min(...ys)],[b.y+b.height,Math.max(...ys)]])assert.ok(Math.abs(a-expected)<1e-8);
 }
 if(x!==0)continue;
 const settings:ElbowSettings={view:'AP',flexion:0,rotation:r,patientX:x,patientY:y,tubeAngleDeg:angle,sidCm,kVp:57,mAs:2,field:full,detector:{grid:false,seed:1,quantumNoise:false}};
 const image=projectElbow(dummy,settings,pose,detector);
 const target=teachingTarget(exam,pose,width,height,settings);
 assert.equal(critiqueExposure(exam,settings,target.field,width,height,image).coverage,100,'Prior rectangular metric can miss both faults');
 const status=(end:keyof typeof bands,f=full)=>sampledProjectionCoverage(bands[end],f,width,height);
 assert.equal(status('heel'),y<0?'off-receptor':'fits');
 assert.equal(status('toes'),y>0?'off-receptor':'fits');
 if(!y){
  const clipped={x:0,y:18,width,height:240};
  assert.equal(status('heel',clipped),'clipped');
  assert.equal(status('toes',clipped),'fits');
  const narrow=projectElbow(dummy,{...settings,field:clipped},pose,detector);
  let restored=0;
  for(let i=0;i<image.fieldMask.length;i++){
   if(narrow.fieldMask[i])assert.equal(narrow.lineIntegral[i],image.lineIntegral[i]);
   if(Math.floor(i/width)>=258&&Math.floor(i/width)<=271&&!narrow.fieldMask[i]&&image.lineIntegral[i]>1)restored++;
  }
  assert.ok(restored>50,'Opening jaws captures actual heel-region rays when the bones fit');
  console.log({bands,restored});
 }
}
