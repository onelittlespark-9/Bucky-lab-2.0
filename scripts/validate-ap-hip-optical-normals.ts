import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {atlasTorsoDisplay,decodeRegionalMesh,poseRegionalMesh,rigidApHipNormals,withRegionalEnvelope,type RegionalRegistration} from '../src/core/regional-mesh';
import {roomSurfaceNormals} from '../src/core/room-surface-normals';
import {renderPositioningSurface} from '../src/core/room-surface-projection';
import {supportApHip} from '../src/core/ap-hip-support';
const source='public/anatomy/regional/hip';
const registration=JSON.parse(readFileSync(source+'.json','utf8')) as RegionalRegistration;
const model=withRegionalEnvelope({...decodeRegionalMesh(Uint8Array.from(readFileSync(source+'.bin')).buffer),registration});
const g={beam:'vertical' as const,detectorWidthMm:240,detectorHeightMm:300,sidMm:1100,sourceDistanceMm:1100,tubeAngleDeg:0,field:{x:0,y:0,width:240,height:300}};
let oldMs=0,newMs=0;
assert.equal(rigidApHipNormals(model,0),rigidApHipNormals(model,0),'Reuse the same neutral normal field');
assert.equal(rigidApHipNormals({...model,registration:{...registration,displayY:[0,120]}},0),undefined);
const warm=rigidApHipNormals(model,0)!;
assert.ok(warm.length>1e6);
for(const side of ['Left','Right'] as const)for(const rotation of [-40,-15,0,15,40]){
 const raw=poseRegionalMesh(model,'Hip','AP',rotation,22,-25,0,[],undefined,undefined,undefined,0,undefined,side);
 const p=supportApHip(raw,'hip-ap',g).pose;
 const old=atlasTorsoDisplay(p,model.registration!,false,.45,false,false,true);
 const start=performance.now(),built=roomSurfaceNormals(old.skin.positions);oldMs+=performance.now()-start;
 const next=performance.now(),reused=rigidApHipNormals(model,rotation)!;newMs+=performance.now()-next;
 const candidate={...old,skin:{...old.skin,opticalNormals:reused}};
 assert.equal(built.length,reused.length);
 let max=0;
 for(let i=0;i<built.length;i+=3)max=Math.max(max,Math.hypot(built[i]-reused[i],built[i+1]-reused[i+1],built[i+2]-reused[i+2]));
 assert.ok(max<.02,'Rigid normal transform drift '+max);
 const a=renderPositioningSurface(old,g),b=renderPositioningSurface(candidate,g);
 assert.deepEqual(a.depth,b.depth);
 assert.equal(a.visible,b.visible);
 let peak=0,changed=0;
 for(let i=0;i<a.data.length;i++){const d=Math.abs(a.data[i]-b.data[i]);peak=Math.max(peak,d);changed+=Number(d!==0);}
 assert.ok(peak<=1&&changed<a.data.length*.005,`Optical witness ${side} ${rotation}: ${peak}, ${changed}`);
 console.log({side,rotation,max,peak,changed});
}
console.log({oldMs,newMs});
