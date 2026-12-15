// Offline engineering comparison: one native femur at a time, not a clinical image.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {Ray,Vector3} from 'three';
import {DETECTOR,detectorLocal,hipPatientPoint,hipLandmarks,referenceHipSetup,setupGeometry,type V} from '../src/core/adapted-hip';
import {decodeRegionalMesh,withRegionalEnvelope} from '../src/core/regional-mesh';
import {projectElbow,type ElbowModel,type PosedElbow} from '../src/core/mesh-elbow';

const p='public/anatomy/regional/hip',bin=readFileSync(p+'.bin'),meta=readFileSync(p+'.json');
const sha=(b:Buffer)=>createHash('sha256').update(b).digest('hex');
assert.equal(sha(bin),'ba739a3729fe83bd6a2402dc15776176d0bb2bb328a69fb860ea54729f4e5f22');
assert.equal(sha(meta),'754c95033ca8329be9458a0b6b2070dc74e6ea5e9da45035220177a417d22c13');
const mesh=withRegionalEnvelope({...decodeRegionalMesh(Uint8Array.from(bin).buffer),registration:JSON.parse(meta.toString())});
// Confirm existing pack registration, without grafting or moving any tissue.
const femurRoot='public/anatomy/regional/femur',fb=readFileSync(femurRoot+'.bin'),fm=readFileSync(femurRoot+'.json');
assert.equal(sha(fb),'4ffb6079b24f6fcbb38c874c1730289a5bf429f551c8a6b3545f7b0aff59f2e8');
assert.equal(sha(fm),'8a0d95b8067f1b3f7f574c85d7800f2edeba3f8e9ea89be09248ce7619e81d45');
const femur={...decodeRegionalMesh(Uint8Array.from(fb).buffer),registration:JSON.parse(fm.toString())};
const tris=(m:typeof femur,label:string)=>{
 const i=[...m.registration.bones,...m.registration.muscles].indexOf(label);
 assert.ok(i>=0);
 return Array.from(m.layers).flatMap((l,k)=>l===i?Array.from(m.positions.subarray(k*9,k*9+9)):[]);
};
for(const [label,expected] of [
 ['ta2-1360.l',5328],['ta2-1307.l',336],['ta2-x-articular-capsule-of-hip-joint.l',300],['ta2-x-articular-capsule-of-knee-joint.l',450],
] as const){
 const [hip,long]=[tris(mesh,label),tris(femur,label)];
 assert.equal(hip.length,expected*9);
 assert.deepEqual(hip,long.map((v,i)=>v+[0,-240,-2][i%3]));
 console.log(label,expected,'exact shared triangles');
}

const {width:w,height:h}=DETECTOR,no:ElbowModel={triangles:[],medial:[0,0,0],lateral:[0,0,0]};
for(const side of ['Left','Right'] as const){
 const m=hipLandmarks(mesh,side),neutral=referenceHipSetup(side,m);
 const index=mesh.registration!.bones.indexOf('ta2-1360.'+(side==='Left'?'l':'r'));
 assert.ok(index>=0);
 for(const shifted of [false,true]){
  const s={...neutral,tubeY:neutral.tubeY+(shifted?35:0),tubeZ:neutral.tubeZ+(shifted?90:0)};
  const g=setupGeometry(s,side,m);assert.ok(g.impact);
  const hit=detectorLocal(g.impact,g);assert.ok(Math.abs(hit[0])<w/2&&Math.abs(hit[1])<h/2);
  const [sx,sy,sd]=detectorLocal(g.source,g);
  assert.ok(sd>700);
  const vs:number[]=[];
  for(let i=0;i<mesh.layers.length;i++)if(mesh.layers[i]===index)for(let k=0;k<9;k+=3){
   const j=i*9+k;
   const atlas=Array.from(mesh.positions.subarray(j,j+3)) as V;
   const local=detectorLocal(hipPatientPoint(atlas,s,m),g);
   assert.ok(local[2]>0&&local[2]<sd,'Entire tested bone must be within the finite slab');
   vs.push(...local);
  }
  const local=Float32Array.from(vs),sheared=local.map((v,i)=>{
   const axis=i%3;
   return axis===2?v:v-(axis===0?sx:sy)*local[i-axis+2]/sd;
  });
  const pose=(positions:Float32Array):PosedElbow=>({positions,colours:new Float32Array(positions.length),layers:new Uint16Array(positions.length/9),boneCount:1,chordLayers:[true]});
  const use=(positions:Float32Array)=>projectElbow(no,{view:'AP',rotation:0,flexion:0,patientX:0,patientY:0,kVp:60,mAs:3,sidCm:sd/10,
   field:{x:0,y:0,width:w,height:h}},pose(positions),{width:w,height:h}).lineIntegral;
  const native=use(local),remapped=use(sheared);
  const ray=new Ray(new Vector3(sx,sy,sd)),a=new Vector3(),b=new Vector3(),c=new Vector3(),out=new Vector3();
  let hits=0,counts=0,unshiftedMax=0,rawShearMax=0,correctedMax=0;
  for(let y=2;y<h;y+=7)for(let x=2;x<w;x+=7){
   const px=x+.5-w/2,py=h/2-y-.5;
   ray.direction.set(px-sx,py-sy,-sd).normalize();
   const limit=Math.hypot(px-sx,py-sy,sd);
   let lo=Infinity,hi=-Infinity;
   for(let i=0;i<local.length;i+=9){
    a.fromArray(local,i);b.fromArray(local,i+3);c.fromArray(local,i+6);
    const v=ray.intersectTriangle(a,b,c,false,out);if(!v)continue;
    const d=v.distanceTo(ray.origin);if(d>limit)continue;
    lo=Math.min(lo,d);hi=Math.max(hi,d);
   }
   const expected=Math.max(0,hi-lo),i=y*w+x;
   if(expected>0)hits++;counts++;
   const axial=remapped[i]/.038,metric=Math.hypot(1,(px-sx)/sd,(py-sy)/sd)/Math.hypot(1,px/sd,py/sd);
   unshiftedMax=Math.max(unshiftedMax,Math.abs(native[i]/.038-expected));
   rawShearMax=Math.max(rawShearMax,Math.abs(axial-expected));
   correctedMax=Math.max(correctedMax,Math.abs(axial*metric-expected));
  }
  assert.ok(hits>25&&correctedMax<.03);
  if(shifted)assert.ok(unshiftedMax>10&&rawShearMax>.1,'Off-axis paths need both projection and true path-length correction');
  else assert.ok(unshiftedMax<.03);
  console.log(side,shifted?'offset focal spot':'centred focal spot',{sx,sy,sd,counts,hits,unshiftedMax,rawShearMax,correctedMax});
 }
}
