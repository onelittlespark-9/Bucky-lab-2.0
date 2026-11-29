import assert from 'node:assert/strict';
import {chestRay,registeredChestRay,chestSpectrum,relativeDetectorFluence} from '../src/core/chest-physics';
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
assert.equal(vascular.fieldMask[0],0);assert.equal(vascular.detectorSignal[0],0);
console.log('Shared vessel geometry, pose, exposure contribution and field mask regression passed.');

 // Disjoint scan paths: a superimposed heart must not erase lung thickness
 // from an anatomically distinct segment along the same detector ray.
const scanPath={envelope:220,lung:100,bone:10,vessel:0,airway:20,fat:20};
assert.ok(registeredChestRay(scanPath,s)<registeredChestRay({...scanPath,airway:0},s));
assert.equal(registeredChestRay({...scanPath,vessel:20},s),registeredChestRay(scanPath,s));
assert.ok(registeredChestRay({...scanPath,lungDense:20},s)>registeredChestRay(scanPath,s));
assert.ok(registeredChestRay({...scanPath,lung:0},s)>registeredChestRay(scanPath,s));
 // Two separated lung slabs on the same ray: the gap is soft tissue, not lung.
coordinates.length=0;labels.length=0;
box(0,100,0,0,10,10,10);box(1,-100,0,0,10,10,10);
box(2,0,0,0,100,100,120);box(3,0,0,-35,80,80,20);box(3,0,0,35,80,80,20);
box(4,0,0,0,30,30,20);
const disjoint:RegionalMesh={positions:new Float32Array(coordinates),layers:new Uint16Array(labels),structures:5,boneCount:2,registration:{region:'Chest',bones:['bone_a','bone_b'],muscles:['skin','lung_l','heart'],materials:['bone','bone','envelope','lung','soft'],sourceKind:'registered-ct-candidate',materialPartitionVersion:1}};
const partitioned=poseRegionalMesh(disjoint,'Chest','AP',0,0,0);
const testSettings={...settings,sidCm:undefined,field:{x:0,y:0,width:220,height:220}};
const actual=projectElbow(model,testSettings,partitioned,detector).lineIntegral[109*220+113];
const expected=registeredChestRay({envelope:120,lung:40,bone:0,airway:0,vessel:0},s);
assert.ok(Math.abs(actual-expected)<.001,'Separated lung segments must not fill the intervening gap');
const uniform=projectElbow(model,testSettings,partitioned,detector).lineIntegral;
for(let y=100;y<120;y++)for(let x=100;x<120;x++)assert.ok(Math.abs(uniform[y*220+x]-expected)<.001,'Shared triangle edge must not double-count ray crossings at '+x+','+y);
console.log('Registered disjoint material paths and nonconvex ray thickness passed.');
