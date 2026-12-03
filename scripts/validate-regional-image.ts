import {MESH_REGIONS} from '../src/core/mesh-regions';
import {REGION_PROFILES,processRegionalImage} from '../src/core/regional-image';
import assert from 'node:assert/strict';
const w=8,h=8,mask=new Uint8Array(w*h).fill(1),line=Float32Array.from({length:w*h},(_,i)=>i/8);
mask[0]=0;
for(const region of [...MESH_REGIONS,'Elbow' as const]){
 assert.ok(REGION_PROFILES[region],region);
 const output=processRegionalImage(region,line,line,mask,w,h);
 assert.equal(output.length,w*h*4);
 assert.equal(output[0],8,region+' collimation');
 assert.equal(output[3],255);
 assert.ok(output[60*4]>output[8*4],region+' attenuation ordering');
}
console.log('All 19 regional processing profiles: routing, masking and attenuation contrast passed');

// Thick abdomen: scatter compresses the detector log signal relative to ideal attenuation.
// Window the expected detector domain, not ideal primary attenuation.
import {simulateDetector} from '../src/core/detector-physics';
const aw=64,ah=64,am=new Uint8Array(aw*ah).fill(1),al=Float32Array.from({length:aw*ah},(_,i)=>i%aw<24?5:i%aw<48?6:7);
const ar=simulateDetector(al,am,aw,ah,{grid:true,seed:4,incidentCounts:195000,scatterStrength:.08,quantumNoise:false});
const ap=processRegionalImage('Abdomen',ar.displayLine,al,am,aw,ah,ar.expectedLine);
const at=(x:number)=>ap[(32*aw+x)*4];
assert.ok(at(36)-at(12)>15,'Abdominal soft tissue contrast must survive scatter');
assert.ok(at(56)-at(36)>10,'Dense structures must remain distinguishable');
assert.ok(at(56)>85,'Abdomen must not collapse to a dark rectangle');
console.log('Thick abdominal detector-domain window regression passed');

// A thin-tissue ramp fades in, rather than making the old hard contour at .05.
// Adjacent displayed values should remain continuous even when field air is present.
const edge=Float32Array.of(0,.02,.04,.06,.08,.12,.16,.2,.6,1,2,4,5);
const fm=new Uint8Array(edge.length).fill(1);fm[12]=0;
for(const region of [...MESH_REGIONS,'Elbow' as const].filter(r=>r!=='Chest')){
 const output=processRegionalImage(region,edge,edge,fm,edge.length,1);
 const g=(x:number)=>output[x*4];
 assert.equal(g(0),12,region+' clear field air');
 assert.ok(g(6)>g(1),region+' thin material fade');
 assert.ok(g(3)-g(2)<5,region+' binary silhouette discontinuity');
 assert.ok(g(10)>g(9)&&g(10)<245,region+' dense tissue detail');
 assert.equal(g(12),8,region+' no processing outside collimation');
}
console.log('All non-chest regions: soft tissue edges and collimation passed');
