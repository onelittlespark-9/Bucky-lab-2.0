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

// The same projected triangle can occupy very different depths along each
// ray. Compute the expected winner from a direct 3D ray/plane intersection.
const sourceY=-g.sourceDistanceMm*Math.tan(g.tubeAngleDeg*Math.PI/180);
const footprint=[[-100,-100],[100,-100],[-100,100]];
const lift=(zs:number[])=>Float32Array.from(footprint.flatMap(([x,y],i)=>{
 const z=zs[i],r=1-z/g.sidMm;
 return [x*r,sourceY+(y-sourceY)*r,z];
}));
const slanted=lift([100,600,100]),flat=lift([390,390,390]);
const scene:RoomAnatomy={kind:'triangles',positions:flat,colours:colours(0,0,1),skin:{positions:slanted,colours:colours(1,0,0),opacity:1}};
const cross=([a,b,c]:number[],[d,e,f]:number[])=>[b*f-c*e,c*d-a*f,a*e-b*d];
const dot=(a:number[],b:number[])=>a.reduce((sum,x,i)=>sum+x*b[i],0);
const A=Array.from(slanted.slice(0,3)),S=[0,sourceY,g.sidMm];
const normal=cross(Array.from(slanted.slice(3,6),(x,i)=>x-A[i]),Array.from(slanted.slice(6,9),(x,i)=>x-A[i]));
const withSkin=renderPositioningSurface(scene,g);
const skinOnly=renderRoomSurface({kind:'triangles',positions:slanted,colours:colours(1,0,0)},g,1,0,true,undefined,undefined,2);
let wrongBefore=0,inFront=0,behind=0,maxErrorMm=0;
for(let x=-79.75;x<=59.75;x+=.5){
 const y=-79.75;
 const t=dot(normal,A.map((p,i)=>p-S[i]))/dot(normal,[x,y-sourceY,-g.sidMm]);
 const exactZ=g.sidMm*(1-t),oldZ=100+500*(x+100)/200;
 const i=Math.floor((g.detectorHeightMm/2-y)*2)*withSkin.width+Math.floor((g.detectorWidthMm/2+x)*2);
 maxErrorMm=Math.max(maxErrorMm,Math.abs(exactZ-skinOnly.depth[i]));
 if(Math.abs(exactZ-390)<.1)continue;
 if(exactZ>390){inFront++;assert.ok(withSkin.data[i*4]>0&&withSkin.data[i*4+2]===0,'Nearer skin must cover bone');}
 else{behind++;assert.ok(withSkin.data[i*4]===0&&withSkin.data[i*4+2]>0,'Nearer bone must cover skin');}
 if((oldZ>390)!==(exactZ>390))wrongBefore++;
}
assert.ok(inFront>60&&behind>60&&wrongBefore>35);
assert.ok(maxErrorMm<.0002,`Optical depth error: ${maxErrorMm} mm`);
console.log('Focal-spot optical occlusion',{inFront,behind,wrongBefore,maxErrorMm});
