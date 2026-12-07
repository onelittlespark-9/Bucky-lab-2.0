import assert from 'node:assert/strict';
import {roomSurfaceNormals} from '../src/core/room-surface-normals';
import type {renderRoomSurface} from '../src/core/room-surface-projection';

export function transferSourceNormals(dense:Float32Array,compact:Float32Array){
 // Meshopt only selects existing positions. A failed exact match must not
 // silently pick the nearest surface across the space between body parts.
 const vertex=(p:Float32Array,i:number)=>p[i]+','+p[i+1]+','+p[i+2];
 const offsets=new Map<string,number>();
 for(let i=0;i<compact.length;i+=3)offsets.set(vertex(compact,i),-1);
 let remaining=offsets.size;
 for(let i=0;i<dense.length&&remaining;i+=3){
  const key=vertex(dense,i);
  if(offsets.get(key)===-1){offsets.set(key,i);remaining--;}
 }
 assert.equal(remaining,0,'Normals must come from the exact retained source vertices');
 // Use a wider normal neighbourhood only on the 1.5 mm source mesh.
 // Snapshots from the irregular compact mesh otherwise vary in scale.
 // Reject sharper creases more strongly than the default two-pass path.
 const high=roomSurfaceNormals(dense,{passes:7,minDot:.78});
 const normals=new Float32Array(compact.length);
 for(let i=0;i<compact.length;i+=3){
  const at=offsets.get(vertex(compact,i))!;
  normals.set(high.subarray(at,at+3),i);
  assert.ok(Math.abs(Math.hypot(normals[i],normals[i+1],normals[i+2])-1)<1e-5);
 }
 return normals;
}

type Eye=ReturnType<typeof renderRoomSurface>;
export function compareOptical(a:Eye,b:Eye,ref:Eye){
 const {width:w,height:h}=a;
 const old:number[]=[],current:number[]=[],oldError:number[]=[],newError:number[]=[];
 for(let y=4;y<h-4;y++)for(let x=4;x<w-4;x++){
  const i=y*w+x,r=4*i;
  // Only compare same-surface flat neighbourhoods, not real folds,
  // silhouettes or the edge of the detector. Criteria are pose invariant.
  if(!a.data[r+3]||!ref.data[r+3]||Math.abs(a.depth[i]-ref.depth[i])>1)continue;
  const ring=[-2,-2*w,2,2*w,-w-1,-w+1,w-1,w+1];
  if(ring.some(d=>!a.data[4*(i+d)+3]||!ref.data[4*(i+d)+3]||Math.abs(ref.depth[i+d]-ref.depth[i])>2))continue;
  const hf=(image:Eye)=>Math.abs(image.data[r]-ring.reduce((v,d)=>v+image.data[4*(i+d)],0)/ring.length);
  old.push(hf(a));current.push(hf(b));
  oldError.push(Math.abs(a.data[r]-ref.data[r]));newError.push(Math.abs(b.data[r]-ref.data[r]));
 }
 const p95=(a:number[])=>a.sort((x,y)=>x-y)[Math.floor(.95*a.length)];
 assert.ok(old.length>10000,'Need broad matched flat-skin evidence');
 const out={samples:old.length,localVariationP95:[p95(old),p95(current)],denseOpticalErrorP95:[p95(oldError),p95(newError)]};
 console.log(out);
 assert.ok(out.localVariationP95[1]<=.85*out.localVariationP95[0], 'Shading must reduce fine mottling');
 assert.ok(out.denseOpticalErrorP95[1]<=out.denseOpticalErrorP95[0], 'Shading must not leave the native optical reference');
 return out;
}
