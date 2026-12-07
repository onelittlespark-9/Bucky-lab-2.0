import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {regionalScatterModel} from '../src/core/detector-physics';
import {decodeRegionalMesh,poseRegionalMesh,withRegionalEnvelope,type RegionalRegistration} from '../src/core/regional-mesh';
import {projectElbow,type ElbowModel,type ElbowSettings} from '../src/core/mesh-elbow';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';
import {regionalDetectorCm} from '../src/core/detector-workspace';
import {processRegionalImage} from '../src/core/regional-image';

const root='public/anatomy/regional/facial-bones',bytes=readFileSync(root+'.bin');
assert.equal(createHash('sha256').update(bytes).digest('hex'),'c23590e4a2650d31a67ee2f3d37243335689b4eb4c7bd5eac836b0726fe5da8a');
const registration=JSON.parse(readFileSync(root+'.json','utf8')) as RegionalRegistration;
const mesh=withRegionalEnvelope({...decodeRegionalMesh(Uint8Array.from(bytes).buffer),registration});
const model:ElbowModel={triangles:[],medial:[0,0,0],lateral:[1,0,0]};
const out=process.env.FACIAL_DETECTOR_EVIDENCE;
if(out)mkdirSync(out,{recursive:true});
type Point=readonly [number,number];
for(const projection of RADIOGRAPHIC_POSITIONS){
 assert.equal(regionalScatterModel(projection.region),projection.region==='Facial bones'?'transmitted-single-scatter':undefined);
 if(projection.region!=='Facial bones')continue;
 const [w,h]=regionalDetectorCm(projection).map(x=>x*10);
 const {sidCm,kVp,mAs,grid}=projection.exposure;
 const {id,tubeAngleDeg}=projection;
 const alternate=id==='facial-om30';
 const patches:readonly {name:string;higher:Point;lower:Point}[]=[{
  name:'Periorbital',higher:alternate?[70,128]:[70,80],lower:alternate?[54,124]:[54,78]
 },{
  name:'Maxillary region',higher:alternate?[62,158]:[62,118],lower:alternate?[43,160]:[42,113]
 }] as const;
 const summaries=[];
 for(const [pitch,yaw,cropped] of [[45,0,0],[25,0,0],[45,12,1],[45,-12,1]]){
  const pose=poseRegionalMesh(mesh,'Facial bones',projection.projection,yaw,0,0,0,[],undefined,undefined,undefined,pitch);
  const field=cropped?{x:15,y:40,width:w-30,height:h-60}:{x:0,y:0,width:w,height:h};
  const settings:ElbowSettings={view:'AP',sidCm,kVp,mAs,rotation:yaw,flexion:0,patientX:0,patientY:0,tubeAngleDeg,field};
  const detector={seed:2,grid:!!grid,scatterStrength:.08};
  const a=projectElbow(model,{...settings,detector},pose,{width:w,height:h});
  const scatterModel=regionalScatterModel(projection.region);
  const b=projectElbow(model,{...settings,detector:{...detector,scatterModel}},pose,{width:w,height:h});
  assert.deepEqual(a.fieldMask,b.fieldMask);
  assert.deepEqual(a.lineIntegral,b.lineIntegral);
  assert.deepEqual(a.detectorResponse!.primary,b.detectorResponse!.primary);
  for(let i=0;i<a.fieldMask.length;i++)if(!a.fieldMask[i]){
   assert.equal(b.detectorResponse!.scatter[i],0);
   assert.equal(b.radiograph[i*4],a.radiograph[i*4]);
  }
  assert.notDeepEqual(a.radiograph,b.radiograph);
  if(pitch!==45||yaw!==0)continue;
  const baseline=a.detectorResponse!,updated=b.detectorResponse!;
  const expected=(d:typeof baseline)=>processRegionalImage('Facial bones',d.expectedLine,a.lineIntegral,a.fieldMask,w,h,d.expectedLine);
  const before=expected(baseline),after=expected(updated);
  const get=(img:ArrayLike<number>,[x,y]:Point,channels:number)=>{
   let sum=0;
   for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)sum+=img[((y+dy)*w+x+dx)*channels];
   return sum/25;
  };
  for(const {name,higher,lower} of patches)for(const side of [0,1]){
   const mirror=([x,y]:Point):Point=>[side?w-1-x:x,y];
   const diff=(m:ArrayLike<number>,channels=1)=>get(m,mirror(higher),channels)-get(m,mirror(lower),channels);
   const native=diff(a.lineIntegral),oldCode=diff(before,4),newCode=diff(after,4);
   assert.ok(native>.45,'Registered source contrast is absent in '+name);
   assert.ok(newCode>Math.max(oldCode+8,oldCode*1.65),'The detector must retain the source contrast in '+name);
   summaries.push({name,side,native,oldCode,newCode});
  }
  if(out)for(const [name,image] of [['baseline',a.radiograph],['revised',b.radiograph]] as const)
   writeFileSync(join(out,id+'-'+name+'.pgm'),Buffer.concat([Buffer.from('P5\n'+w+' '+h+'\n255\n'),Buffer.from(image.filter((_,i)=>!(i%4)))]));
 }
 console.log(id);console.table(summaries);
}
