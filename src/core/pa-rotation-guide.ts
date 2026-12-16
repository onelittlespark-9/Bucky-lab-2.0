import type {ElbowSettings,PosedElbow} from './mesh-elbow';
import type {RegionalMesh} from './regional-mesh';
import {receptorPoint} from './room-surface-projection';

export type PaRotationGuide={
 width:number;height:number;
 clavicles:readonly [{x:number;y:number},{x:number;y:number}];
 spine:{x:number;y:number};
 gapsMm:readonly [number,number];
};

/** Select fixed source patches, then project their posed vertices onto the
 * acquired receptor. Do not infer actual visibility, a patient MSP, or an
 * automatic rotation score from a landmark overlay. */
export function paRotationGuide(mesh:RegionalMesh,pose:PosedElbow,width:number,height:number,
 settings:Pick<ElbowSettings,'sidCm'|'tubeAngleDeg'>,flip:boolean,captured:Uint8Array):PaRotationGuide|null{
 if(mesh.registration?.sourceKind!=='radregistry-credited-candidate'||captured.length!==width*height||
  pose.positions.length!==mesh.positions.length||pose.layers!==mesh.layers)return null;
 const names=mesh.registration.bones;
 const sid=Math.max(700,(settings.sidCm??180)*10);
 const geometry={sidMm:sid,sourceDistanceMm:sid,tubeAngleDeg:settings.tubeAngleDeg??0,
  detectorWidthMm:width,detectorHeightMm:height,beam:'horizontal' as const,field:{x:0,y:0,width,height}};
 function patch(name:string,axis:number,sign:number,radius:number){
  const layer=names.indexOf(name);
  if(layer<0)return null;
  const ids=new Map<string,number>();
  let edge=Infinity;
  for(let t=0;t<mesh.layers.length;t++)if(mesh.layers[t]===layer)for(let k=0;k<9;k+=3){
   const i=t*9+k,p=mesh.positions;
   edge=Math.min(edge,sign*p[i+axis]);
   ids.set(`${p[i]},${p[i+1]},${p[i+2]}`,i);
  }
  let x=0,y=0,z=0,n=0;
  for(const i of ids.values())if(sign*mesh.positions[i+axis]<=edge+radius){
   x+=pose.positions[i];y+=pose.positions[i+1];z+=pose.positions[i+2];n++;
  }
  if(!n)return null;
  const [dx,dy]=receptorPoint([x/n,y/n,z/n],geometry);
  const u=width/2+dx,v=height/2-dy;
  if(![u,v].every(Number.isFinite)||u<0||u>=width||v<0||v>=height||
   !captured[Math.floor(v)*width+Math.floor(u)])return null;
  return {x:flip?width-u:u,y:v};
 }
 const left=patch('ta2-1168.l',0,1,8),right=patch('ta2-1168.r',0,-1,8);
 const spine=patch('ta2-x-vertebra-t3.m',2,1,4);
 if(!left||!right||!spine)return null;
 const clavicles=left.x<right.x?[left,right] as const:[right,left] as const;
 return {width,height,clavicles,spine,gapsMm:[Math.abs(spine.x-clavicles[0].x),Math.abs(clavicles[1].x-spine.x)]};
}
