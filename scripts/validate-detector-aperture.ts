import assert from 'node:assert/strict';
import { projectElbow, type ElbowModel, type ElbowSettings, type PosedElbow } from '../src/core/mesh-elbow';
import { fieldGeometry } from '../src/core/room-geometry';

const w=16,h=12,detector={width:w,height:h},unused={} as ElbowModel;
const settings:ElbowSettings={
 view:'AP',flexion:0,rotation:0,patientX:0,patientY:0,kVp:75,mAs:5,sidCm:110,tubeAngleDeg:-15,
 detector:{grid:false,seed:11,scatterStrength:0,quantumNoise:false},
 field:{x:0,y:0,width:w,height:h},
};
// Parallel slab faces: skin [10,50], dense material [20,40], over every detector ray.
const faces:number[]=[],layers:number[]=[];
for(const [layer,[near,far]] of [[10,50],[20,40]].entries()){
 for(const [z,reverse] of [[near,false],[far,true]] as const){
  const a=[-25,-32,z],b=[25,-32,z],c=[25,28,z],d=[-25,28,z];
  for(const triangle of reverse?[[a,c,b],[a,d,c]]:[[a,b,c],[a,c,d]]){
   faces.push(...triangle.flat());layers.push(layer);
  }
 }
}
const mesh:PosedElbow={positions:new Float32Array(faces),layers:new Uint16Array(layers),colours:new Float32Array(faces.length),boneCount:0,
 regionalEnvelopeLayer:0,radiographRegion:'Forearm',chordLayers:[true,false],intervalLayers:[false,true],regionalMaterials:['envelope','bone']};
const sampledDensity:PosedElbow={...mesh,abdomenPose:{density:{dimensions:[4,4,4],spacingMm:[20,20,20],centre:[1.5,1.5,1.5],hu:new Int16Array(64)},cos:1,sin:0,x:0,y:0,z:50}};
for(const [name,pose] of [['mesh with material intervals',mesh],['registered density',sampledDensity]] as const){
 const full=projectElbow(unused,settings,pose,detector);
 assert.ok(full.lineIntegral.every(x=>x>0));
 for(const f of [
  {x:0,y:0,width:w,height:h},
  {x:2,y:3,width:8,height:6},
  {x:3.25,y:2.25,width:7,height:5},
  {x:3.5,y:2.5,width:7,height:5},
  {x:3.5+1e-14,y:2.5+1e-14,width:7,height:5},
  {x:-2.25,y:7.25,width:7,height:7},
  {x:7.25,y:4.25,width:.5,height:.5},
  {x:7.1,y:4.1,width:.2,height:.2},
  {x:7.5,y:4.5,width:0,height:5},
  {x:7.5,y:4.5,width:5,height:0},
  {x:w+2,y:h+2,width:5,height:5},
 ]){
  const beam=fieldGeometry({beam:'horizontal',tubeAngleDeg:-15,sidMm:1100,sourceDistanceMm:1100,detectorWidthMm:w,detectorHeightMm:h,
   field:{x:f.x/w*100,y:f.y/h*100,width:f.width/w*100,height:f.height/h*100}});
  const result=projectElbow(unused,{...settings,field:f},pose,detector);
  const expected=Array.from({length:w*h},(_,i)=>{
   const x=i%w+.5,y=Math.floor(i/w)+.5;
   // Treat exact optical boundaries as half-open (left/top in); a few ulps
   // from the UI's percent roundtrip should not change a boundary tie.
   const inField=x>=f.x-1e-12&&x<f.x+f.width-1e-12&&y>=f.y-1e-12&&y<f.y+f.height-1e-12;
   if([x-f.x,x-(f.x+f.width),y-f.y,y-(f.y+f.height)].every(d=>Math.abs(d)>1e-12))
    assert.equal(beam.containsPoint(x-w/2,h/2-y,0),inField);
   return Number(inField);
  });
  assert.deepEqual([...result.fieldMask],expected,name+' field '+JSON.stringify(f));
  result.lineIntegral.forEach((v,i)=>{
   assert.equal(v,expected[i]?full.lineIntegral[i]:0,'Keep the same path and material lengths on every retained ray');
   assert.equal(result.detectorResponse?.primary[i],expected[i]?full.detectorResponse?.primary[i]:0);
  });
 }
 console.log(name+': exact light-to-detector membership, material path and primary counts across 11 fields');
}
