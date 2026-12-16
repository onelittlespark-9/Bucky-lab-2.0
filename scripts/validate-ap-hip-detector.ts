import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {regionalScatterModel} from '../src/core/detector-physics';
import {Vector3 as V} from 'three';
import {decodeRegionalMesh,withRegionalEnvelope,poseRegionalMesh,type ApHipSide,type RegionalRegistration} from '../src/core/regional-mesh';
import {hipLandmarks} from '../src/core/adapted-hip';
import {projectElbow,type ElbowSettings,type ElbowModel,type PosedElbow} from '../src/core/mesh-elbow';
import {receptorPoint} from '../src/core/room-surface-projection';

const root='public/anatomy/regional/hip', bytes=readFileSync(root+'.bin');
assert.equal(createHash('sha256').update(bytes).digest('hex'),'ba739a3729fe83bd6a2402dc15776176d0bb2bb328a69fb860ea54729f4e5f22',
 'Revalidate the fixed source samples before updating this pack');
const raw=decodeRegionalMesh(new Uint8Array(bytes).buffer);
const registration=JSON.parse(readFileSync(root+'.json','utf8')) as RegionalRegistration,mesh=withRegionalEnvelope({...raw,registration});
const dummy:ElbowModel={triangles:[],medial:[0,0,0],lateral:[1,0,0]}, w=240,h=300;
const settings:ElbowSettings={view:'AP',rotation:0,flexion:0,patientX:0,patientY:0,kVp:73,mAs:25,sidCm:110,tubeAngleDeg:0,field:{x:16,y:25,width:208,height:250},detector:{grid:true,seed:4,scatterStrength:.08,quantumNoise:false}};
const geometry={sidMm:1100,sourceDistanceMm:1100,tubeAngleDeg:0,detectorWidthMm:w,detectorHeightMm:h,beam:'vertical' as const,field:settings.field};
const mean=(q:V[])=>q.reduce((a,b)=>a.add(b),new V()).divideScalar(q.length);
function sphere(ps:V[]){
 const avg=mean(ps),m=Array.from({length:4},()=>Array(5).fill(0));
 for(const v of ps){const [x,y,z]=v.clone().sub(avg).toArray(),r=[2*x,2*y,2*z,1],b=x*x+y*y+z*z;for(let i=0;i<4;i++){for(let j=0;j<4;j++)m[i]![j]+=r[i]!*r[j]!;m[i]![4]+=r[i]!*b;}}
 for(let i=0;i<4;i++){let a=i;for(let j=i+1;j<4;j++)if(Math.abs(m[j]![i])>Math.abs(m[a]![i]))a=j;[m[i],m[a]]=[m[a]!,m[i]!];const n=m[i]![i];for(let j=i;j<5;j++)m[i]![j]/=n;for(let k=0;k<4;k++)if(k!==i){const f=m[k]![i];for(let j=i;j<5;j++)m[k]![j]-=f*m[i]![j];}}
 const d=new V(m[0]![4],m[1]![4],m[2]![4]);return {p:avg.add(d),r:Math.sqrt(m[3]![4]+d.lengthSq())};
}
function base(s:ApHipSide){return poseRegionalMesh(mesh,'Hip','AP',0,0,0,undefined,undefined,undefined,undefined,undefined,undefined,undefined,s);}
function only(p:PosedElbow,ls:number[]){
 const x:number[]=[],set=new Set(ls);
 for(let i=0;i<p.layers.length;i++)if(set.has(p.layers[i]))for(let j=i*9;j<i*9+9;j++)x.push(p.positions[j]!);
 return {positions:Float32Array.from(x),colours:new Float32Array(x.length),layers:new Uint16Array(x.length/9),boneOnly:true};
}
function stats(v:number[]){
 v.sort((a,b)=>a-b);return [v.length,...[.1,.5,.9].map(q=>+v[Math.floor(q*(v.length-1))]?.toFixed(3))];
}
const route=regionalScatterModel('Hip','AP');
assert.equal(route,'transmitted-single-scatter');
assert.equal(regionalScatterModel('Hip','AP','atlas'),route);
assert.equal(regionalScatterModel('Hip','AP','registered-regional-density'),undefined);
assert.equal(regionalScatterModel('Hip','Lateral'),undefined);
assert.equal(regionalScatterModel('Hip',''),undefined);
assert.equal(regionalScatterModel('Femur','AP'),undefined);
assert.equal(regionalScatterModel('Pelvis','AP'),undefined);
for(const side of ['Left','Right'] as const){
 const fixed=base(side),sg=side==='Left'?1:-1,offset=side==='Left'?0:180;
 const joint=hipLandmarks(mesh,side), layer=registration.bones.indexOf('ta2-1360.'+(sg===1?'l':'r'));
 const pp=new Map<string,V>();
 for(let k=0;k<mesh.layers.length;k++)if(mesh.layers[k]===layer)for(let j=k*9;j<k*9+9;j+=3){ const v=new V(...mesh.positions.subarray(j,j+3));pp.set(v.toArray().join(','),v);}
 const pts=[...pp.values()],cap=pts.filter(p=>p.y>=-60&&Math.abs(p.x-joint.midline)<108),head=sphere(cap);
 const rings=[-160,-220,-280,-320].map(y=>mean(pts.filter(p=>Math.abs(y-p.y)<9)));
 const axis=rings[3]!.clone().sub(rings[0]!).normalize(),dz=fixed.positions[2]!-mesh.positions[2]!;
 const hp=head.p.clone().add(new V(offset,0,dz));
 const present=(v:V)=>{const [x,y]=receptorPoint(v.toArray(),geometry);return [w/2+x,h/2-y];};
 const [hx,hy]=present(hp);
 assert.ok(cap.length>300&&head.r>22&&head.r<26&&axis.y<-.97);
 const bone=projectElbow(dummy,{...settings,detector:undefined},only(fixed,[layer]),{width:w,height:h}).lineIntegral;
 const pelvis=projectElbow(dummy,{...settings,detector:undefined},only(fixed,[0,1,2]),{width:w,height:h}).lineIntegral;
 const a=projectElbow(dummy,settings,fixed,{width:w,height:h}),b=projectElbow(dummy,{...settings,detector:{...settings.detector!,scatterModel:route}},fixed,{width:w,height:h});
 assert.deepEqual(a.fieldMask,b.fieldMask);
 assert.deepEqual(a.lineIntegral,b.lineIntegral);
 assert.deepEqual(a.detectorResponse!.primary,b.detectorResponse!.primary);
 const medians=[];
 for(const n of ['old','transmitted'] as const){
  const r=n==='old'?a:b,d=r.detectorResponse!, g=r.radiograph;
  const strip:number[][]=[],norm:number[][]=[];
  for(let y=Math.floor(hy)-18;y<=hy+37;y++)for(let x=Math.floor(hx)-9*sg-30;x<=hx+30;x++){
   const i=y*w+x;if(!a.fieldMask[i])continue;
   if(bone[i]>.2){strip.push([a.lineIntegral[i]!,d.expectedLine[i]!,d.primary[i]!,d.scatter[i]!,g[i*4]!]);}
   for(const j of [i+4*sg,i+4*w]){
    if(bone[i]!>.38&&bone[j]!<.03&&Math.abs(pelvis[i]!-pelvis[j]!)<.1&&a.fieldMask[j]){
      norm.push([Math.abs(a.lineIntegral[i]!-a.lineIntegral[j]!),Math.abs(d.expectedLine[i]!-d.expectedLine[j]!),Math.abs(g[i*4]!-g[j*4]!)]);
    }
   }
  }
  assert.ok(norm.length>=60&&strip.length>=2000,'The source-defined comparisons must remain in field');
  const edge=[0,1,2].map(i=>stats(norm.map(v=>v[i]!))[2]!);
  const scatter=stats(strip.map(v=>v[3]!))[2]!;
  medians.push({edge,scatter});
  console.log(side,n,{adjacentRays:norm.length,edge,scatter});
  for(let i=0;i<r.fieldMask.length;i++)if(!r.fieldMask[i])assert.equal(g[i*4],8);
 }
 const [legacy,corrected]=medians;
 assert.ok(legacy!.scatter>1500&&corrected!.scatter<150);
 assert.ok(corrected!.edge[1]!>legacy!.edge[1]!*2&&corrected!.edge[2]!>=legacy!.edge[2]!+4);
 // Offline counterexample only: anatomical yaw changes the raw silhouette.
 // Leave every other layer fixed and never expose this diagnostic pose in UI.
 const shape=bone.map(v=>Number(v>.1));
 for(const deg of [-20,-10,10,20]){
  const moved=new Float32Array(fixed.positions),q=new V();
  for(let i=0;i<fixed.layers.length;i++)if(fixed.layers[i]===layer)for(let j=i*9;j<i*9+9;j+=3){
   q.fromArray(fixed.positions,j).sub(hp).applyAxisAngle(axis,deg*Math.PI/180).add(hp);moved.set(q.toArray(),j);
  }
  const p={...fixed,positions:moved},body=projectElbow(dummy,settings,p,{width:w,height:h});
  const f=projectElbow(dummy,{...settings,detector:undefined},only(p,[layer]),{width:w,height:h}).lineIntegral;
  const profile=shape.reduce((n,v,i)=>n+Number(!!v!==(f[i]!>.1)),0);
  const changedRaw=body.lineIntegral.reduce((n,v,i)=>n+Number(Math.abs(v-a.lineIntegral[i]!)>.03),0);
  assert.deepEqual(body.fieldMask,a.fieldMask);
  assert.ok(profile>200&&changedRaw>2000);
  console.log(side,'offline bone-only trial',deg,{profile,changedRaw});
 }
}
