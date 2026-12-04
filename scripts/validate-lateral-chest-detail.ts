/** Offline causal comparison of anatomy, detector and display with matched lateral exposures. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {decodeRegionalMesh,poseRegionalMesh,type RegionalRegistration} from '../src/core/regional-mesh';
import {correctLateralReviewContact} from '../src/core/lateral-detector-contact';
import {regionalDetectorCm} from '../src/core/detector-workspace';
import {projectElbow,type ElbowSettings} from '../src/core/mesh-elbow';
import {simulateDetector} from '../src/core/detector-physics';
import {processChestImage} from '../src/core/chest-image';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';

const src='build/radregistry-source-review';
const target=process.argv[2]??'registered';
const withContact=process.argv.includes('--detector-contact');
const posedDir=process.argv.find(arg=>arg.startsWith('--pose-dir='))?.slice(11);
assert.ok((!withContact&&!posedDir)||target==='posed');
assert.ok(['registered','posed','atlas'].includes(target));
const dir=join(src,'lateral-detail',target+(posedDir?'-candidate':'')+(withContact?'-contact':''));
await mkdir(dir,{recursive:true});
const isAtlas=target==='atlas';
const assetDir=isAtlas?'public/anatomy/regional':join(src,'chest-review');
const metadata=JSON.parse(await readFile(posedDir?join(posedDir,'raised-review.json'):join(assetDir,'chest.json'),'utf8')) as RegionalRegistration&{binarySha256?:string};
const bytes=await readFile(target==='posed'?join(posedDir??join(src,'detail-posed'),'raised-review.bin'):join(assetDir,'chest.bin'));
if(!isAtlas){
 const expected=target==='posed'&&!posedDir?JSON.parse(await readFile(join(src,'detail-posed/lateral-fit.json'),'utf8')).reviewPackSha256.raised:metadata.binarySha256;
 assert.equal(createHash('sha256').update(bytes).digest('hex'),expected);
}
const mesh={...decodeRegionalMesh(new Uint8Array(bytes).buffer),registration:metadata};
const position=RADIOGRAPHIC_POSITIONS.find(p=>p.id==='chest-lateral-erect')!;
const initial=poseRegionalMesh(mesh,'Chest',position.projection,0,0,0);
const [w,h]=regionalDetectorCm(position).map(cm=>cm*10);
const pose=withContact?correctLateralReviewContact(initial,{detectorWidthMm:w,detectorHeightMm:h}).pose:initial;
const names=pose.chestLayerNames!;
const axial=names.map(n=>isAtlas?/spine_thoracic/i.test(n):/vertebra-t(?:8|9|10|11|12)\./.test(n));
assert.ok(axial.some(Boolean),'Expected named thoracic vertebral geometry');
const branches=names.map(n=>/^pulmonary_segmental_/.test(n));
const config:ElbowSettings={view:'AP',flexion:0,rotation:0,patientX:0,patientY:0,...position.exposure,field:{x:0,y:0,width:w,height:h}};
const model={triangles:[],medial:[0,0,0] as [number,number,number],lateral:[1,0,0] as [number,number,number]};
const trace=(hide?:boolean[])=>projectElbow(model,config,hide?{...pose,materialWeights:pose.materialWeights!.map((a,i)=>hide[i]?0:a)}:pose,{width:w,height:h});
const all=trace(),noSpine=trace(axial),noVessels=branches.some(Boolean)?trace(branches):null;
const thickness=all.lineIntegral;
const sourceMask=Uint8Array.from(thickness,(a,i)=>Number(a>2&&a-noSpine.lineIntegral[i]>.08));
const indices=Array.from(sourceMask.keys()).filter(i=>sourceMask[i]);
const vesselIndices=noVessels?Array.from(thickness.keys()).filter(i=>all.lineIntegral[i]-noVessels.lineIntegral[i]>.035):[];
assert.ok(indices.length>200,'Too few lower thoracic rays with source contrast');
const quantile=(input:number[],p:number)=>input.sort((a,b)=>a-b)[Math.floor((input.length-1)*p)];
const sample=(from:Float32Array,delta?:Float32Array)=>indices.map(i=>from[i]-(delta?.[i]??0));
const counts=14000*position.exposure.mAs/3*(180/position.exposure.sidCm)**2*(position.exposure.kVp/100)**1.5;
const renderDetector=(line:Float32Array,grid:boolean,quantumNoise:boolean,transport:boolean)=>simulateDetector(line,all.fieldMask,w,h,{
 grid,seed:17,incidentCounts:counts,scatterStrength:.08,quantumNoise,
 scatterModel:transport?'transmitted-single-scatter':undefined,
});
const results=[];
for(const mode of ['legacy','transport','transport-window'] as const)for(const grid of [false,true]){
 const transport=mode!=='legacy',window=mode==='transport-window';
 const settings={view:'lateral' as const,lateralTransfer:window?'transmitted-single-scatter' as const:undefined};
 const signal=renderDetector(all.lineIntegral,grid,false,transport),without=renderDetector(noSpine.lineIntegral,grid,false,transport);
 const noisy=renderDetector(all.lineIntegral,grid,true,transport);
 const pixels=processChestImage(signal.displayLine,all.fieldMask,w,h,settings);
 const ablated=processChestImage(without.displayLine,all.fieldMask,w,h,settings);
 const noisyPixels=processChestImage(noisy.displayLine,all.fieldMask,w,h,settings);
 const noVesselImage=noVessels?processChestImage(renderDetector(noVessels.lineIntegral,grid,false,transport).displayLine,all.fieldMask,w,h,settings):null;
 if(target==='posed'&&window&&!grid){
  // Verify the opt-in path through the same projector used by the room.
  const acquired=projectElbow(model,{...config,detector:{
   grid,seed:17,scatterStrength:.08,scatterModel:'transmitted-single-scatter',
  }},pose,{width:w,height:h});
  assert.deepEqual(acquired.lineIntegral,thickness);
  assert.deepEqual(acquired.radiograph,noisyPixels);
 }
 const contrast=indices.map(i=>pixels[i*4]-ablated[i*4]);
 const s=(mode==='legacy'?'':mode+'-')+(grid?'grid':'no-grid');
 await writeFile(join(dir,s+'.pgm'),Buffer.concat([Buffer.from(`P5\n${w} ${h}\n255\n`),Buffer.from(noisyPixels.filter((_,i)=>i%4===0))]));
 results.push({
  grid,lateralWindow:window,scatterModel:transport?'transmitted-single-scatter':'legacy',
  medianScatterFraction:quantile(indices.map(i=>signal.scatter[i]/Math.max(1e-9,signal.scatter[i]+signal.primary[i])),.5),
  medianLogSignal:quantile(sample(signal.displayLine),.5),
  medianSpineDetectorDelta:quantile(sample(signal.displayLine,without.displayLine),.5),
  medianSpineGrayDelta:quantile(contrast,.5), visibleSpinePixels:contrast.filter(n=>n>=3).length,
  p90GrayNoise:quantile(indices.map(i=>Math.abs(pixels[i*4]-noisyPixels[i*4])),.90),
  medianGrayNoise:quantile(indices.map(i=>Math.abs(pixels[i*4]-noisyPixels[i*4])),.5),
  visibleVesselPixels:noVesselImage?vesselIndices.filter(i=>pixels[i*4]-noVesselImage[i*4]>=3).length:null,
 });
}
if(target==='posed'){
 const baseline=results.find(r=>!r.grid&&r.scatterModel==='legacy')!;
 const candidate=results.find(r=>!r.grid&&r.lateralWindow)!;
 assert.ok(candidate.medianSpineGrayDelta>=5&&candidate.medianSpineGrayDelta>3*baseline.medianSpineGrayDelta);
 assert.ok(candidate.medianGrayNoise<=3&&candidate.p90GrayNoise<=7);
 assert.ok(candidate.visibleSpinePixels>3*baseline.visibleSpinePixels);
}
const report={target,pose:'lateral erect',thoracicPixels:indices.length,medianPrimarySpineDelta:quantile(sample(thickness,noSpine.lineIntegral),.5),medianPrimaryAttenuation:quantile(sample(thickness),.5),vesselPixels:vesselIndices.length,results};
await writeFile(join(dir,'detail.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
