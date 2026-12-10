import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decodeRegionalMesh,poseRegionalMesh,withRegionalEnvelope,type RegionalRegistration} from '../src/core/regional-mesh';
import {seatFootOnTable} from '../src/core/mesh-table-support';
import {projectElbow,type ElbowSettings} from '../src/core/mesh-elbow';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';
import {fieldGeometry} from '../src/core/room-geometry';
import {teachingTarget} from '../src/core/manual-exposure';

const region='Foot' as const;
const dp=RADIOGRAPHIC_POSITIONS.find(p=>p.id==='foot-dp')!;
assert.equal(dp.tubeAngleDeg,-10);
assert.ok(RADIOGRAPHIC_POSITIONS.filter(p=>p.region===region&&p.id!==dp.id).every(p=>p.tubeAngleDeg===0));
const root='public/anatomy/regional/foot';
const r=JSON.parse(readFileSync(root+'.json','utf8')) as RegionalRegistration;
const mesh=withRegionalEnvelope({...decodeRegionalMesh(Uint8Array.from(readFileSync(root+'.bin')).buffer),registration:r});
const width=240,height=300,sidMm=dp.exposure.sidCm*10;
const g={beam:'vertical' as const,detectorWidthMm:width,detectorHeightMm:height};
const centre=seatFootOnTable(poseRegionalMesh(mesh,region,'DP',0,0,0),g).pose;
const dummy={triangles:[],medial:[0,0,0] as [number,number,number],lateral:[1,0,0] as [number,number,number]};
const settings=(tubeAngleDeg:number):ElbowSettings=>({view:'AP',flexion:0,rotation:0,patientX:0,patientY:0,tubeAngleDeg,
 kVp:dp.exposure.kVp,mAs:dp.exposure.mAs,sidCm:dp.exposure.sidCm,field:{x:10,y:20,width:220,height:260},
 detector:{grid:false,seed:1,quantumNoise:false}});
const render=(angle:number)=>projectElbow(dummy,settings(angle),centre,{width,height});
const old=render(0),heelward=render(dp.tubeAngleDeg),toeward=render(10);
assert.deepEqual(old.fieldMask,heelward.fieldMask);
assert.deepEqual(toeward.fieldMask,heelward.fieldMask);
const sourceFor=(angle:number)=>fieldGeometry({...g,sidMm,sourceDistanceMm:sidMm,tubeAngleDeg:angle,field:{x:50,y:50,width:0,height:0}}).source;
assert.ok(sourceFor(dp.tubeAngleDeg)[1]>0,'The source is towards the toes, so the beam points heelward');
const metric=(a:ReturnType<typeof render>,start:number,end:number,threshold:number)=>{
 let n=0;
 for(let y=start;y<end;y++)for(let x=0;x<width;x++)n+=Number(a.lineIntegral[y*width+x]>threshold);
 return n;
};
// Same registered patient, field, SID and exposure. Compare primary
// log-attenuation before display processing, not final white pixels.
const highPath=[old,heelward,toeward].map(v=>metric(v,195,280,11));
const midfootHigh=[old,heelward,toeward].map(v=>metric(v,130,195,11));
console.log({highPath,midfootHigh});
assert.ok(heelward.radiograph.some((v,i)=>v!==old.radiograph[i]));
assert.ok(highPath[1]<highPath[0]*.55,'Fewer high-attenuation rays over the proximal part of the foot');
assert.ok(midfootHigh[2]>midfootHigh[1]+1000,'Toe-ward angulation must not pass as equivalent');

const target=teachingTarget(dp,centre,width,height,settings(dp.tubeAngleDeg));
const perpendicular=teachingTarget(dp,centre,width,height,settings(0));
assert.ok(target.centering&&perpendicular.centering);
assert.ok(target.centering.x>125&&target.centering.x<132&&target.centering.y>166&&target.centering.y<173);
assert.ok(target.centering.y-perpendicular.centering.y>8);
assert.ok(target.field.x>=0&&target.field.x+target.field.width<width&&target.field.y>=0&&target.field.y+target.field.height<height);
const moved=seatFootOnTable(poseRegionalMesh(mesh,region,'DP',0,22,15),g).pose;
const movedTarget=teachingTarget(dp,moved,width,height,settings(dp.tubeAngleDeg));
assert.ok(movedTarget.centering&&movedTarget.centering.x-target.centering.x>22&&target.centering.y-movedTarget.centering.y>15);
console.log({target,movedTarget});
