import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decodeRegionalMesh,poseRegionalMesh,withRegionalEnvelope,type RegionalRegistration} from '../src/core/regional-mesh';
import {projectElbow,type ElbowSettings} from '../src/core/mesh-elbow';
import {wristNoiseCase,wristNoiseSetup} from '../src/core/wrist-noise-case';

const root='public/anatomy/regional/wrist';
const registration=JSON.parse(readFileSync(root+'.json','utf8')) as RegionalRegistration;
assert.equal(registration.region,'Wrist');
const mesh=withRegionalEnvelope({...decodeRegionalMesh(Uint8Array.from(readFileSync(root+'.bin')).buffer),registration});
const [low,high]=wristNoiseCase(mesh);
assert.deepEqual(low.mask,high.mask,'Changing mAs must not enlarge the exposed field');
assert.deepEqual(low.primary,high.primary,'Changing mAs must not change primary attenuation');
assert.equal(low.samples,high.samples);
const expectedDifference=high.expected.reduce((max,v,i)=>Math.max(max,Math.abs(v-low.expected[i])),0);
assert.ok(expectedDifference<.001);
assert.ok(low.noise>3*high.noise);
const {width,height,kVp,sidCm,field}=wristNoiseSetup;
const pose=poseRegionalMesh(mesh,'Wrist','PA',0,0,0);
const settings:ElbowSettings={view:'AP',flexion:0,rotation:0,patientX:0,patientY:0,kVp,sidCm,mAs:high.mAs,
 field:{x:0,y:0,width,height}};
const dummy={triangles:[],medial:[0,0,0] as [number,number,number],lateral:[1,0,0] as [number,number,number]};
const reference=projectElbow(dummy,settings,pose,{width,height});
let clipped=0,atBoundary=0;
for(let i=0;i<low.mask.length;i++)if(!low.mask[i]){
 assert.equal(low.pixels[4*i],8);assert.equal(high.pixels[4*i],8);
 if(reference.lineIntegral[i]>.25){
  clipped++;
  if(Math.floor(i/width)===field.y-1)atBoundary++;
 }
}
assert.ok(clipped>500&&atBoundary>15,'The field must cut through anatomy, not only air');
console.log({beforeNoise:low.noise,afterNoise:high.noise,tissueSamples:low.samples,clipped,atBoundary,expectedDifference});
