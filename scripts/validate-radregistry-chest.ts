import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {loadRegisteredChestCandidate,poseRegionalMesh,atlasTorsoDisplay,type RegionalRegistration} from '../src/core/regional-mesh';
import {projectElbow,type ElbowSettings} from '../src/core/mesh-elbow';
import {chestDisplayOrientation,orientRadiograph} from '../src/core/radiograph-orientation';
import {renderRoomSurface} from '../src/core/room-surface-projection';
const dir='build/radregistry-source-review/chest-review',bytes=await readFile(dir+'/chest.bin'),meta=JSON.parse(await readFile(dir+'/chest.json','utf8')) as RegionalRegistration&{binarySha256:string;sourceKind:string;structures:{name:string;voxels:number}[]};
assert.equal(createHash('sha256').update(bytes).digest('hex'),meta.binarySha256);
assert.equal(meta.sourceKind,'radregistry-credited-candidate');
const mesh=await loadRegisteredChestCandidate(new File([new Uint8Array(bytes)],'chest.bin'),new File([JSON.stringify(meta)],'chest.json'));
assert.equal(mesh.registration?.sourceKind,'radregistry-credited-candidate');
await assert.rejects(()=>loadRegisteredChestCandidate(new File([new Uint8Array(bytes)],'chest.bin'),new File([JSON.stringify({...meta,binarySha256:'0'.repeat(64)})],'chest.json')),/hash mismatch/);
assert.equal(meta.materials?.length,mesh.structures);
assert.ok(['skin','lung_l','lung_r','heart','diaphragm','trachea','bronchi','aorta','pulmonary_vessels','pulmonary_segmental_arteries','pulmonary_segmental_veins'].every(n=>meta.muscles.includes(n)));
const dummy={triangles:[],medial:[0,0,0] as [number,number,number],lateral:[1,0,0] as [number,number,number]};
const w=350,h=430,cfg:ElbowSettings={view:'AP',flexion:0,rotation:0,patientX:0,patientY:0,kVp:125,mAs:2,sidCm:180,field:{x:0,y:0,width:w,height:h}};
const geo={sidMm:1800,sourceDistanceMm:1800,detectorWidthMm:w,detectorHeightMm:h,tubeAngleDeg:0,beam:'horizontal' as const,field:{x:0,y:0,width:100,height:100}};
const results=[];
for(const projection of ['PA erect','AP','Lateral erect']){
 const pose=poseRegionalMesh(mesh,'Chest',projection,0,0,0),surface=atlasTorsoDisplay(pose,meta,true,.8);
 const output=projectElbow(dummy,cfg,pose,{width:w,height:h}),room=renderRoomSurface(surface,geo);
 assert.ok(room.visible>100&&output.lineIntegral.some(v=>v>1));
 const weights=pose.materialWeights!.map((weight,i)=>['lung_l','lung_r'].includes(pose.chestLayerNames![i])?0:weight);
 const homogeneous=projectElbow(dummy,cfg,{...pose,materialWeights:weights},{width:w,height:h});
 const densityPixels=output.lineIntegral.filter((v,i)=>v<homogeneous.lineIntegral[i]-.005).length;
 assert.ok(densityPixels>100,projection+' insufficient source lung contribution');
 // Compare identical acquisition with only the segmental vascular layers
 // disabled. Keep grid and scatter; disable random noise for causal comparison.
 const vascularCfg={...cfg,detector:{grid:true,seed:123,scatterStrength:.08,quantumNoise:false}};
 const noVessels={...pose,materialWeights:pose.materialWeights!.map((weight,i)=>/^pulmonary_segmental_/.test(pose.chestLayerNames![i])?0:weight)};
 const withVessels=projectElbow(dummy,vascularCfg,pose,{width:w,height:h});
 const withoutVessels=projectElbow(dummy,vascularCfg,noVessels,{width:w,height:h});
 let vascularPixels=0,visibleVascularPixels=0,peakContrast=0;
 for(let i=0;i<w*h;i++){
  // Restrict to rays with a lung contribution, avoiding hilar-only claims.
  if(output.lineIntegral[i]>=homogeneous.lineIntegral[i]-.005)continue;
  const delta=withVessels.lineIntegral[i]-withoutVessels.lineIntegral[i];
  const visible=withVessels.radiograph[i*4]-withoutVessels.radiograph[i*4];
  if(delta>.015){vascularPixels++;if(visible>=2)visibleVascularPixels++;peakContrast=Math.max(peakContrast,visible)}
 }
 assert.ok(vascularPixels>100,projection+' insufficient segmental vessel attenuation');
 assert.ok(visibleVascularPixels>50,projection+' vascular contrast lost during processing');
 const narrow=projectElbow(dummy,{...cfg,field:{x:0,y:0,width:w/2,height:h}},pose,{width:w,height:h});
 assert.ok(narrow.lineIntegral.every((v,i)=>i%w<w/2||v===0));
 const moved=poseRegionalMesh(mesh,'Chest',projection,0,20,0);
 const changed=projectElbow(dummy,cfg,moved,{width:w,height:h});
 assert.ok(changed.lineIntegral.some((v,i)=>Math.abs(v-output.lineIntegral[i])>.1));
 const orientation=chestDisplayOrientation(pose,projection);
 if(projection!=='Lateral erect'){assert.ok(orientation,'Missing labelled lung orientation');assert.equal(orientation.flip,projection==='PA erect','Unexpected source laterality or acquisition pose');}
 const display=orientRadiograph(output.radiograph,w,h,!!orientation?.flip);
 const slug=projection.toLowerCase().replaceAll(' ','-');
 await writeFile(dir+'/'+slug+'.pgm',Buffer.concat([Buffer.from('P5\n'+w+' '+h+'\n255\n'),Buffer.from(display.filter((_,i)=>i%4===0))]));
 const noVesselDisplay=orientRadiograph(withoutVessels.radiograph,w,h,!!orientation?.flip);
 await writeFile(dir+'/'+slug+'-without-segmental-vessels.pgm',Buffer.concat([Buffer.from('P5\n'+w+' '+h+'\n255\n'),Buffer.from(noVesselDisplay.filter((_,i)=>i%4===0))]));
 const rgb=room.data.filter((_,i)=>i%4!==3);
 await writeFile(dir+'/'+slug+'-room.ppm',Buffer.concat([Buffer.from('P6\n'+room.width+' '+room.height+'\n255\n'),Buffer.from(rgb)]));
 results.push({projection,visibleRoomPixels:room.visible,attenuatedPixels:output.lineIntegral.filter(v=>v>.1).length,collimation:'passed',translation:'passed',lungContributionPixels:densityPixels,vascularPixels,visibleVascularPixels,peakVascularGrayContrast:peakContrast,clinicalDisplay:orientation?'patient left on viewer right':'unchanged lateral',clinicalReview:'pending'});
}
await writeFile(dir+'/validation.json',JSON.stringify(results,null,2));console.log(results);
