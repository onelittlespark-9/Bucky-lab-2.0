import assert from 'node:assert/strict';
import {chestRay,chestSpectrum,relativeDetectorFluence} from '../src/core/chest-physics';
import {processChestImage} from '../src/core/chest-image';
const path={envelope:220,lung:150,bone:0,vessel:0,airway:0},s=chestSpectrum(120);
const lung=chestRay(path,s),soft=chestRay({...path,lung:0},s);
assert.ok(lung>0&&soft>lung);
assert.ok(chestRay({...path,vessel:5},s)>lung);
assert.ok(chestRay({...path,lungIntermediate:10},s)>lung);
assert.ok(chestRay({...path,lungDense:10},s)>chestRay({...path,lungIntermediate:10},s));
assert.equal(chestRay({...path,lung:0,lungDense:100},s),soft);
assert.ok(chestRay({...path,lungDense:10000,lungIntermediate:10000},s)<=soft);
assert.ok(chestRay({...path,bone:12},s)>lung);
assert.ok(chestRay({...path,airway:10},s)<lung);
assert.ok(chestRay(path,chestSpectrum(70))>lung);
assert.equal(chestRay({...path,envelope:0},s),0);
assert.ok(relativeDetectorFluence(lung,6,180)>relativeDetectorFluence(lung,3,180));
assert.ok(relativeDetectorFluence(lung,3,180)>relativeDetectorFluence(lung,3,200));
const px=processChestImage(new Float32Array([lung,soft,100]),new Uint8Array([1,1,0]),3,1,{detail:0});
assert.ok(px[4]>px[0]&&px[8]===8);
// Separate occupied ray intervals must not bridge mediastinal gaps. Reversing the
// winding of the entire model does not change its material budget.
import {orientedMaterialIntervals,occupiedPath} from '../src/core/projection-material-path';
const shells=[2,1,8,-1,12,1,18,-1,14,1,20,-1];
const tissue=orientedMaterialIntervals(shells)!;
assert.deepEqual(tissue,[[2,8],[12,20]]);
assert.deepEqual(orientedMaterialIntervals(shells.map((v,i)=>i%2?-v:v)),tissue);
assert.deepEqual(orientedMaterialIntervals([0,1,5,-1,5,1,10,-1]),[[0,10]]);
assert.equal(orientedMaterialIntervals([0,1,5,1,10,-1]),null,'Open surfaces used measured chord fallback');
assert.equal(occupiedPath(tissue,[[6,14]],4,19),7,'Heart substitutes only where it intersects occupied lung');
assert.equal(occupiedPath([...tissue,[6,15]],[],0,30),18,'Overlapping lungs must be counted once');
assert.ok(chestRay({...path,bone:30,trabecular:22},s)<chestRay({...path,bone:30},s));
assert.ok(chestRay({...path,bone:30,trabecular:22},s)>lung,'Attenuating vertebrae remain visible');

const ramp=Float32Array.of(.2,1.1,2,3.1,4,5,7,10),grayRamp=processChestImage(ramp,new Uint8Array(ramp.length).fill(1),ramp.length,1,{detail:0});
for(let i=1;i<ramp.length;i++)assert.ok(grayRamp[i*4]>=grayRamp[(i-1)*4],'Chest display must remain monotonic');
assert.ok(grayRamp[5*4]-grayRamp[4*4]<grayRamp[3*4]-grayRamp[2*4],'Bright shoulder must compress high attenuation');
assert.ok(grayRamp.at(-4)!<210,'White shoulder must retain headroom at the default setting');

console.log('Chest attenuation, tissue substitution, vessel contrast, kVp, fluence and collimation processing passed.');

// Two synthetic closed lung envelopes exercise the augmentation and registration
// without remote files. This is a geometry regression, not clinical anatomy.
import * as THREE from 'three';
import {addChestVessels} from '../src/core/chest-vessels';
import {poseRegionalMesh,atlasTorsoDisplay,type RegionalMesh} from '../src/core/regional-mesh';
import {projectElbow,type ElbowSettings} from '../src/core/mesh-elbow';
const coordinates:number[]=[],labels:number[]=[];
function box(layer:number,x:number,y:number,z:number,w:number,h:number,d:number){
 const indexed=new THREE.BoxGeometry(w,h,d);indexed.translate(x,y,z);
 const g=indexed.toNonIndexed(),p=g.getAttribute('position');
 for(let j=0;j<p.count;j++){coordinates.push(p.getX(j),p.getY(j),p.getZ(j));if(j%3===0)labels.push(layer);}
 indexed.dispose();g.dispose();
}
box(0,0,0,0,12,180,15);box(1,0,0,-40,20,100,8);
box(2,0,0,0,240,250,150);box(3,-60,0,0,100,200,100);box(4,60,0,0,100,200,100);
const mesh:RegionalMesh={positions:new Float32Array(coordinates),layers:new Uint16Array(labels),structures:5,boneCount:2,registration:{region:'Chest',bones:['spine','sternum'],muscles:['skin','lung_l','lung_r'],materials:['bone','bone','envelope','lung','lung'],displayY:[-200,200]}};
const augmented=addChestVessels(mesh);
assert.equal(augmented.structures,6);
assert.ok(augmented.positions.length>mesh.positions.length);
assert.equal(augmented.registration?.muscles.at(-1),'synthetic_pulmonary_vessels');
assert.equal(addChestVessels(augmented),augmented);
const before=poseRegionalMesh(mesh,'Chest','PA erect',0,0,0),after=poseRegionalMesh(augmented,'Chest','PA erect',0,0,0);
const moved=poseRegionalMesh(augmented,'Chest','PA erect',0,15,0);
assert.equal(moved.positions.length,after.positions.length);
assert.ok(Math.abs(moved.positions.at(-3)!-after.positions.at(-3)!-15)<.001);
const display=atlasTorsoDisplay(after,augmented.registration!,false,.32);
assert.ok(display.positions.length>atlasTorsoDisplay(before,mesh.registration!,false,.32).positions.length);
const model={triangles:[],medial:[0,0,0] as [number,number,number],lateral:[1,0,0] as [number,number,number]};
const settings:ElbowSettings={view:'AP',flexion:0,rotation:0,patientX:0,patientY:0,kVp:120,mAs:3,sidCm:180,field:{x:20,y:20,width:180,height:180}};
const detector={width:220,height:220};
const plain=projectElbow(model,settings,before,detector),vascular=projectElbow(model,settings,after,detector);
assert.ok(vascular.lineIntegral.some((v,i)=>v>plain.lineIntegral[i]+.005));
const atlasVascularPixels=vascular.lineIntegral.filter((v,i)=>v>plain.lineIntegral[i]+.015).length;
assert.ok(atlasVascularPixels>100,'Synthetic atlas vascular network must measurably contribute beyond hilar roots');
const atlasVisiblePixels=vascular.lineIntegral.filter((v,i)=>v>plain.lineIntegral[i]+.015&&vascular.radiograph[i*4]>plain.radiograph[i*4]+1).length;
assert.ok(atlasVisiblePixels>50,'Synthetic vascular attenuation must survive display processing');
console.log({atlasVascularPixels,atlasVisiblePixels});
assert.deepEqual(vascular.radiograph,processChestImage(vascular.displayLine,vascular.fieldMask,detector.width,detector.height),'The learning and simulator chest pipelines must share the same default processing');
assert.equal(vascular.fieldMask[0],0);assert.equal(vascular.detectorSignal[0],0);
console.log('Shared vessel geometry, pose, exposure contribution and field mask regression passed.');

import {chestDisplayOrientation,orientRadiograph} from '../src/core/radiograph-orientation';
const pa=chestDisplayOrientation(before,'PA erect')!,ap=chestDisplayOrientation(poseRegionalMesh(mesh,'Chest','AP',0,0,0),'AP')!;
assert.notEqual(pa.flip,ap.flip);
assert.equal(chestDisplayOrientation(before,'Lateral erect'),null);
const asymmetric=new Uint8ClampedArray([11,12,13,255,21,22,23,255,31,32,33,255,41,42,43,255]);
assert.deepEqual(orientRadiograph(asymmetric,2,2,true),new Uint8ClampedArray([21,22,23,255,11,12,13,255,41,42,43,255,31,32,33,255]));
assert.equal(orientRadiograph(asymmetric,2,2,false),asymmetric);
assert.equal(asymmetric[0],11);
for(const o of [pa,ap])assert.ok((o.flip?-o.leftX:o.leftX)>(o.flip?-o.rightX:o.rightX));
console.log('Frontal clinical orientation, asymmetric field reflection, immutable acquisition and lateral exclusion passed.');

// The lateral detector range gets its own contrast response without touching PA.
const sideInput=Float32Array.of(1.9,2.35,2.6,4,9),sideMask=Uint8Array.of(1,1,1,1,0);
const side=processChestImage(sideInput,sideMask,5,1,{view:'lateral',detail:0});
const front=processChestImage(sideInput,sideMask,5,1,{detail:0});
assert.ok(side[8]-side[0]>1.6*(front[8]-front[0]),'Lateral mid-range visibility');
assert.equal(side[16],8,'Lateral processing must not leak across the field');

// In the lateral pose the near skin can be outside ±100 mm in neutral X.
// Receptor support must use the rotated coordinates instead.
const flankMesh={...mesh,positions:mesh.positions.slice()};
for(let i=0;i<flankMesh.layers.length;i++)if(flankMesh.layers[i]===2)for(let j=0;j<9;j+=3)flankMesh.positions[i*9+j]*=1.45;
const lateral=poseRegionalMesh(flankMesh,'Chest','Lateral erect',0,0,0);
let contact=Infinity;
for(let i=0;i<lateral.positions.length;i+=3)if(Math.abs(lateral.positions[i])<100&&Math.abs(lateral.positions[i+1])<110)contact=Math.min(contact,lateral.positions[i+2]);
assert.ok(Math.abs(contact-8)<.02,'Lateral near flank must remain above the fixed receptor plane');

// Uniform patches isolate the optional detector-matched lateral transfer from
// sharpening effects; this is a display test, not an anatomy-source test.
const displayBand=(value:number,transfer=false)=>processChestImage(new Float32Array(81).fill(value),new Uint8Array(81).fill(1),9,9,{
 view:'lateral',lateralTransfer:transfer?'transmitted-single-scatter':undefined,detail:0,
})[40*4];
assert.ok(displayBand(5.45,true)-displayBand(5.25,true)>=8);
assert.ok(displayBand(5.45,true)-displayBand(5.25,true)>displayBand(5.45)-displayBand(5.25));
assert.ok(displayBand(8.4,true)>displayBand(6.6,true));
assert.ok(displayBand(8.4,true)<245);
console.log('Opt-in lateral window preserves dense-path display contrast and highlight headroom.');
