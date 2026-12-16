import assert from 'node:assert/strict';
import type {RoomAnatomy} from '../src/core/room-anatomy';
import type {RoomGeometry} from '../src/core/room-geometry';
import {renderPositioningSurface,renderRoomSurface} from '../src/core/room-surface-projection';

const g:RoomGeometry={detectorWidthMm:350,detectorHeightMm:430,sourceDistanceMm:1100,sidMm:1100,tubeAngleDeg:9,beam:'vertical',field:{x:20,y:20,width:65,height:64}};
const triangles=(z:number)=>Float32Array.from([-77,-61,z,75,-49,z,-34,65,z]);
const colours=(...rgb:number[])=>Float32Array.from([...rgb,...rgb,...rgb]);
const positioned:RoomAnatomy={kind:'triangles',positions:triangles(30),colours:colours(0,0,1),skin:{positions:triangles(50),colours:colours(1,0,0),opacity:1}};
for(const [scale,shift] of [[1,0],[1.65,27]]){
 const legacy=renderRoomSurface(positioned,g,scale,shift),sharp=renderPositioningSurface(positioned,g,scale,shift);
 assert.equal(sharp.width,legacy.width*2);
 assert.equal(sharp.height,legacy.height*2);
 assert.ok(sharp.width<=1024&&sharp.height<=1280);
 let partial=0,count=0,red=0,blue=0;
 for(let y=0;y<legacy.height;y++)for(let x=0;x<legacy.width;x++){
  const j=(y*2*sharp.width+x*2)*4;
  const alphas=[j+3,j+7,j+4*sharp.width+3,j+4*sharp.width+7];
  const filled=alphas.filter(i=>sharp.data[i]>0).length;
  if(filled&&filled<4)partial++;
  count+=filled;
 }
 for(let j=0;j<sharp.data.length;j+=4){if(sharp.data[j]>0)red++;if(sharp.data[j+2]>0)blue++;}
 assert.ok(partial>40,'True per-sample rasterization must resolve partial geometry at legacy pixel borders');
 assert.ok(red>1000&&blue>100,'Anatomical layers must share sampling, including exposed and obscured parts');
 assert.ok(Math.abs(count/4-legacy.visible)<Math.max(5,legacy.visible*.015),'Silhouette area must remain stable');
 const hidden={...positioned,skin:{...positioned.skin!,opacity:0}};
 assert.deepEqual(renderPositioningSurface(hidden,g,scale,shift),renderRoomSurface(hidden,g,scale,shift),'Do not enlarge the skeletal-only rendering');
 console.log('Optical grid',{scale,shift,partial,legacy:legacy.visible,supersampled:count/4});
}
