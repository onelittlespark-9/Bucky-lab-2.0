import {POSITION_FIX_CASES,fixPosition,positionFixImage,type Adjustment} from '../core/position-fix';
import {loadRegionalMesh,type RegionalMesh} from '../core/regional-mesh';
import type {MeshRegion} from '../core/mesh-regions';

const port=globalThis as unknown as {postMessage:(data:unknown,transfer?:Transferable[])=>void};
const models=new Map<string,Promise<RegionalMesh>>();
globalThis.onmessage=async ({data}:{data:{sequence:number;id:string;movement:Adjustment}})=>{
 const {sequence,id,movement}=data;
 try{
  const c=POSITION_FIX_CASES.find(x=>x.id===id);if(!c)throw Error('Unknown exercise.');
  const p=fixPosition(c);let pending=models.get(p.region);
  if(!pending){pending=loadRegionalMesh(p.region as MeshRegion,p.projection).catch(e=>{models.delete(p.region);throw e;});models.set(p.region,pending);}
  const model=await pending;
  const {res,points,tableSupportMm,coverage,ankleOverlap}=positionFixImage(c,model,movement);
  port.postMessage({sequence,id,width:res.width,height:res.height,points,tableSupportMm,coverage,ankleOverlap,pixels:res.radiograph},[res.radiograph.buffer]);
 }catch(e){port.postMessage({sequence,id,error:e instanceof Error?e.message:String(e)});}
};
