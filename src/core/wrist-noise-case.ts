import {projectElbow,type ElbowSettings} from './mesh-elbow';
import {loadRegionalMesh,poseRegionalMesh,type RegionalMesh} from './regional-mesh';

export const wristNoiseSetup={width:180,height:240,kVp:55,sidCm:110,field:{x:10,y:82,width:160,height:148}};
const dummy={triangles:[],medial:[0,0,0] as [number,number,number],lateral:[1,0,0] as [number,number,number]};

export function wristNoiseCase(mesh:RegionalMesh) {
 const {width,height,kVp,sidCm,field}=wristNoiseSetup;
 const pose=poseRegionalMesh(mesh,'Wrist','PA',0,0,0);
 const base:ElbowSettings={view:'AP',flexion:0,rotation:0,patientX:0,patientY:0,kVp,sidCm,field,
  mAs:0.15,detector:{grid:false,seed:23,scatterStrength:.08}};
 return [base.mAs,2.4].map(mAs=>{
  const a=projectElbow(dummy,{...base,mAs},pose,{width,height});
  const detector=a.detectorResponse!;
  const pixels=new Uint8ClampedArray(a.fieldMask.length*4);
  let squared=0,samples=0;
  for(let i=0;i<a.fieldMask.length;i++){
   // Common fixed display, not the room's adaptive processing. Outside
   // the exposed field remains black independent of detector noise.
   const grey=a.fieldMask[i]?12+229*Math.min(1,detector.displayLine[i]/3):8;
   pixels[4*i]=pixels[4*i+1]=pixels[4*i+2]=grey;
   pixels[4*i+3]=255;
   if(a.fieldMask[i]&&a.lineIntegral[i]>.45&&a.lineIntegral[i]<2.5){
    squared+=(detector.displayLine[i]-detector.expectedLine[i])**2;
    samples++;
   }
  }
  if(samples<100)throw new Error('No valid wrist tissue samples');
  return {mAs,pixels,noise:Math.sqrt(squared/samples),samples,primary:a.lineIntegral,mask:a.fieldMask,expected:detector.expectedLine};
 });
}

export async function loadWristNoiseCase(){
 return wristNoiseCase(await loadRegionalMesh('Wrist','PA')).map(({mAs,pixels,noise})=>({mAs,pixels,noise}));
}
