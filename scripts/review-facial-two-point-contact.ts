import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {decodeRegionalMesh,poseRegionalMesh,withRegionalEnvelope,type RegionalRegistration} from '../src/core/regional-mesh';
import {projectElbow,type ElbowSettings,type ElbowModel} from '../src/core/mesh-elbow';
import {teachingTarget} from '../src/core/manual-exposure';
import {regionalScatterModel} from '../src/core/detector-physics';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';

const root='public/anatomy/regional/facial-bones',raw=readFileSync(root+'.bin');
assert.equal(createHash('sha256').update(raw).digest('hex'),'c23590e4a2650d31a67ee2f3d37243335689b4eb4c7bd5eac836b0726fe5da8a');
const registration=JSON.parse(readFileSync(root+'.json','utf8')) as RegionalRegistration;
const mesh=withRegionalEnvelope({...decodeRegionalMesh(Uint8Array.from(raw).buffer),registration});
const shell=mesh.registration!.materials!.indexOf('envelope');
assert.equal(shell,230);
const w=180,h=240,detector={width:w,height:h};
const dummy:ElbowModel={triangles:[],medial:[0,0,0],lateral:[1,0,0]};
type Witness={pitch:number;yaw:number;nose:number|null;chin:number|null;support:[number,number,number];supportOnBucky:boolean;limitingLayer:number;skinMin:number;score:number};
function measure(pitch:number,yaw:number):Witness{
 const p=poseRegionalMesh(mesh,'Facial bones','Occipito-mental',yaw,0,0,0,[],undefined,undefined,undefined,pitch,{widthMm:w,heightMm:h,clearanceMm:0});
 const {noseMm:nose,chinMm:chin}=p.facialContact!;
 let i=0,skinMin=Infinity;
 for(let j=0;j<p.positions.length;j+=3){
  const gap=p.positions[j+2];
  if(gap<p.positions[i+2])i=j;
  if(mesh.layers[Math.floor(j/9)]===shell)skinMin=Math.min(skinMin,gap);
 }
 assert.ok(Math.abs(p.positions[i+2]-.25)<.001,'Never force face through the plane');
 return {pitch,yaw,nose,chin,support:[mesh.positions[i],mesh.positions[i+1],mesh.positions[i+2]],
  supportOnBucky:Math.abs(p.positions[i])<=w/2&&Math.abs(p.positions[i+1])<=h/2,
  limitingLayer:p.layers[Math.floor(i/9)],skinMin,score:Math.max(nose??Infinity,chin??Infinity)};
}
const central=Array.from({length:86},(_,i)=>measure(i-20,0));
const broad:number[][]=[];
for(let pitch=-20;pitch<=65;pitch+=5)for(let yaw=-45;yaw<=45;yaw+=5)broad.push([pitch,yaw]);
const sweep=broad.map(([p,y])=>measure(p,y));
const best=(xs:Witness[])=>xs.reduce((a,b)=>a.score<=b.score?a:b);
const neutral=central[65],low=best(central),coarse=best(sweep);
const refinement:Witness[]=[];
for(let pitch=Math.max(-20,coarse.pitch-4);pitch<=Math.min(65,coarse.pitch+4);pitch++)
 for(let yaw=Math.max(-45,coarse.yaw-4);yaw<=Math.min(45,coarse.yaw+4);yaw++)refinement.push(measure(pitch,yaw));
const fine=best(refinement);
assert.ok(neutral.score>44&&neutral.score<45&&neutral.limitingLayer===shell);
assert.ok(low.pitch===9&&low.score>13&&low.score<14&&low.skinMin>11.9);
assert.equal(registration.muscles[low.limitingLayer-mesh.boneCount],'ta2-946.m');
assert.ok(fine.pitch===7&&fine.yaw===-43&&fine.score>6.8&&fine.score<7);
assert.equal(registration.muscles[fine.limitingLayer-mesh.boneCount],'ta2-940.r');
assert.ok([...central,...sweep,...refinement].every(q=>q.supportOnBucky&&q.score>6.8));
console.log({meshSha256:createHash('sha256').update(raw).digest('hex'),count:[central.length,sweep.length,refinement.length],neutral,low,coarse,fine,
 interiorSupportCount:[central,sweep,refinement].map(track=>track.filter(q=>q.supportOnBucky).length),
 nearEqual:central.find(q=>q.pitch===8)});
for(const position of RADIOGRAPHIC_POSITIONS.filter(p=>p.region==='Facial bones')){
 const s:ElbowSettings={view:'AP',rotation:0,flexion:0,patientX:0,patientY:0,kVp:position.exposure.kVp,mAs:position.exposure.mAs,sidCm:position.exposure.sidCm,
  tubeAngleDeg:position.tubeAngleDeg,field:{x:0,y:0,width:w,height:h},detector:{grid:!!position.exposure.grid,quantumNoise:false,seed:1,scatterStrength:.08,scatterModel:regionalScatterModel(position.region)}};
 const test=[neutral,low].map(({pitch,yaw})=>{
  const p=poseRegionalMesh(mesh,'Facial bones',position.projection,yaw,0,0,0,[],undefined,undefined,undefined,pitch,{widthMm:w,heightMm:h,clearanceMm:0});
  return {image:projectElbow(dummy,s,p,detector),guide:teachingTarget(position,p,w,h,s)};
 });
 const [a,b]=test;
 assert.deepEqual(a.image.fieldMask,b.image.fieldMask);
 const n=a.image.lineIntegral.reduce((n,x,i)=>n+Number(Math.abs(x-b.image.lineIntegral[i])>.05),0);
 assert.ok(n>1000);
 assert.ok(a.guide.centering&&b.guide.centering);
 assert.ok(Math.abs(a.guide.centering.y-b.guide.centering.y)>20);
 console.log(position.id,{changedPrimaryCells:n,orbitalRimRows:[a.guide.centering.y,b.guide.centering.y],fieldRows:[a.guide.field.y,b.guide.field.y]});
 if(process.env.FACE_OFFLINE_EVIDENCE)for(let i=0;i<test.length;i++)writeFileSync(process.env.FACE_OFFLINE_EVIDENCE+'/'+position.id+'-'+i+'.rgba',test[i].image.radiograph);
}
