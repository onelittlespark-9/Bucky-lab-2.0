import {meshSlug,type MeshRegion} from './mesh-regions';
import type {PosedElbow} from './mesh-elbow';
export type RegionalMesh={positions:Float32Array;layers:Uint16Array;structures:number;boneCount:number};
export function decodeRegionalMesh(buffer:ArrayBuffer):RegionalMesh{
 const v=new DataView(buffer);if(v.byteLength<16||v.getUint32(0,true)!==0x32474d52)throw Error('Missing regional anatomy binary');
 const count=v.getUint32(4,true),structures=v.getUint32(8,true),boneCount=v.getUint32(12,true);
 if(!count||structures<2||structures>256||boneCount<2||boneCount>structures||v.byteLength!==16+count*40)throw Error('Regional anatomy file invalid');
 const positions=new Float32Array(count*9),layers=new Uint16Array(count);
 for(let i=0;i<count;i++){const o=16+i*40,layer=v.getUint32(o,true);if(layer>=structures)throw Error('Invalid structure index');layers[i]=layer;for(let j=0;j<9;j++)positions[i*9+j]=v.getFloat32(o+4+j*4,true);}
 if(!positions.every(Number.isFinite)||new Set(layers).size!==structures)throw Error('Incomplete anatomical geometry');
 return {positions,layers,structures,boneCount};
}
export async function loadRegionalMesh(region:MeshRegion){const r=await fetch('/anatomy/regional/'+meshSlug(region)+'.bin',{cache:'no-cache',signal:AbortSignal.timeout(30000)});if(!r.ok||r.headers.get('content-type')?.includes('text/html'))throw Error('Regional anatomy asset unavailable');return decodeRegionalMesh(await r.arrayBuffer());}
export function poseRegionalMesh(mesh:RegionalMesh,region:MeshRegion,projection:string,rotation:number,x:number,y:number):PosedElbow{
 const lateral=/lateral/i.test(projection),oblique=/oblique/i.test(projection),mortise=/mortise/i.test(projection),a=(rotation+(lateral?90:oblique?45:mortise?15:0))*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
 const positions=new Float32Array(mesh.positions.length),colours=new Float32Array(positions.length);
 let minZ=Infinity,contactZ=Infinity;for(let i=0;i<positions.length;i+=3){const px=mesh.positions[i],py=mesh.positions[i+1],pz=mesh.positions[i+2];positions[i]=px*c-pz*s+x;positions[i+1]=py+y;positions[i+2]=px*s+pz*c;minZ=Math.min(minZ,positions[i+2]);if(Math.abs(px)<100&&Math.abs(py)<110)contactZ=Math.min(contactZ,positions[i+2]);colours.set(mesh.layers[Math.floor(i/9)]<mesh.boneCount?[.91,.83,.68]:[.72,.38,.30],i);}
 // Position the selected rigid regional anatomy above the receptor without changing shape.
 for(let i=2;i<positions.length;i+=3)positions[i]+=8-(Number.isFinite(contactZ)?contactZ:minZ);
 return {positions,colours,layers:mesh.layers,boneCount:mesh.boneCount};
}

/** Display selection never changes the exposure's posed buffer or material labels. */
export function regionalDisplayMesh(pose:PosedElbow,showMuscles:boolean){
 if(showMuscles)return {positions:pose.positions,colours:pose.colours,kind:'triangles' as const};
 const positions:number[]=[],colours:number[]=[];
 for(let i=0;i<pose.layers.length;i++){if(pose.layers[i]>=(pose.boneCount??3))continue;positions.push(...pose.positions.subarray(i*9,i*9+9));colours.push(...pose.colours.subarray(i*9,i*9+9));}
 return {positions:new Float32Array(positions),colours:new Float32Array(colours),kind:'triangles' as const};
}
