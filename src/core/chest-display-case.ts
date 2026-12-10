import {regionalDetectorCm} from './detector-workspace';
import {regionalScatterModel} from './detector-physics';
import {projectElbow,type ElbowModel,type ElbowSettings} from './mesh-elbow';
import {regionalPresetField} from './projection-material-path';
import {RADIOGRAPHIC_POSITIONS} from './radiographic-positions';
import {chestDisplayOrientation,orientRadiograph} from './radiograph-orientation';
import {loadChestSource,poseRegionalMesh,type RegionalMesh} from './regional-mesh';

const emptyMesh:ElbowModel={triangles:[],medial:[0,0,0],lateral:[1,0,0]};
export function chestDisplayCase(mesh:RegionalMesh){
 const projection=RADIOGRAPHIC_POSITIONS.find(p=>p.id==='chest-pa-erect');
 if(!projection)throw new Error('Missing PA chest teaching projection');
 const [width,height]=regionalDetectorCm(projection).map(cm=>cm*10);
 const f=regionalPresetField(projection.region),{kVp,mAs,sidCm,grid}=projection.exposure;
 const field={x:f.x*width/100,y:f.y*height/100,width:f.width*width/100,height:f.height*height/100};
 const pose=poseRegionalMesh(mesh,'Chest',projection.projection,0,0,0);
 const scatterModel=regionalScatterModel('Chest',projection.projection,mesh.registration?.sourceKind);
 if(scatterModel!=='transmitted-single-scatter')throw new Error('Registered frontal anatomy unavailable');
 const settings:ElbowSettings={view:'AP',rotation:0,flexion:0,patientX:0,patientY:0,
  kVp,mAs,sidCm,field,tubeAngleDeg:projection.tubeAngleDeg,detector:{grid:!!grid,seed:23,scatterStrength:.08,scatterModel}};
 // Acquire once. View B is a presentation curve on this very same exposure,
 // not another exposure or a different noise seed.
 const acquisition=projectElbow(emptyMesh,settings,pose,{width,height});
 if(!acquisition.detectorResponse)throw new Error('Missing detector measurement');
 const {measured}=acquisition.detectorResponse,{fieldMask}=acquisition;
 const brightened=acquisition.radiograph.slice();
 let counts=0,samples=0;
 for(let i=0;i<fieldMask.length;i++){
  if(!fieldMask[i])continue;
  counts+=measured[i];
  samples++;
  // Fixed midtone lift keeps the black and white points and does not
  // change the mask, display orientation, or acquired detector samples.
  for(let c=0;c<3;c++){
   const j=4*i+c,v=brightened[j];
   if(v>8)brightened[j]=8+247*((v-8)/247)**.58;
  }
 }
 if(!samples||!Number.isFinite(counts)||counts<=0)throw new Error('No valid exposed detector samples');
 const flip=!!chestDisplayOrientation(pose,projection.projection)?.flip;
 return {width,height,field,flip,acquisition,meanCounts:counts/samples,samples,
  views:[acquisition.radiograph,brightened].map(pixels=>orientRadiograph(pixels,width,height,flip))};
}

export async function loadChestDisplayCase(){
 const {width,height,meanCounts,samples,views}=chestDisplayCase(await loadChestSource('PA erect'));
 return {width,height,meanCounts,samples,views};
}
