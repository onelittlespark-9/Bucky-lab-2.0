import assert from 'node:assert/strict';
import {patientSurfaceTone} from '../src/core/patient-surface-tone';
import {renderRoomSurface,receptorPoint} from '../src/core/room-surface-projection';

for(let i=0;i<=100;i++){
 const q=i/100,t=patientSurfaceTone(q);
 assert.equal(t,patientSurfaceTone(-q),'Mixed source winding must not invert the treatment');
 assert.ok(t>=.69&&t<=1&&t>=patientSurfaceTone(Math.max(0,q-.01)));
}
assert.ok(patientSurfaceTone(.001)-patientSurfaceTone(0)<1e-6,'Do not introduce a hard brightness edge at perpendicular normals');

const geometry={sidMm:1100,sourceDistanceMm:1100,detectorWidthMm:350,detectorHeightMm:430,tubeAngleDeg:15,beam:'vertical' as const,field:{x:0,y:0,width:100,height:100}};
const positions=new Float32Array([-45,-45,18,45,-45,18,45,45,18,-45,-45,18,45,45,18,-45,45,18]);
const colours=new Float32Array(positions.length).fill(.8);
const orig=positions.slice(),coloursOrig=colours.slice();
const mesh={positions,colours,kind:'triangles' as const};
const plain=renderRoomSurface(mesh,geometry),skin=renderRoomSurface({positions:new Float32Array(),colours:new Float32Array(),kind:'triangles',skin:{positions,colours,opacity:1}},geometry);
assert.deepEqual([plain.width,plain.height],[175,215]);
assert.deepEqual([skin.width,skin.height],[350,430]);
const alphaCentre=(image:typeof plain)=>{
 let x=0,y=0,n=0;
 for(let j=0;j<image.height;j++)for(let i=0;i<image.width;i++)if(image.data[(j*image.width+i)*4+3]){
  x+=(i+.5)/image.width;y+=(j+.5)/image.height;n++;
 }
 return [x/n,y/n,n/(image.width*image.height)];
};
const A=alphaCentre(plain),B=alphaCentre(skin),[x,y]=receptorPoint([0,0,18],geometry);
assert.ok(Math.abs(B[0]-(.5+x/350))<.002&&Math.abs(B[1]-(.5-y/430))<.002);
assert.ok(A.every((v,i)=>Math.abs(v-B[i])<.003),'Higher display sampling must not move the skin or alter the physical footprint');
assert.deepEqual(positions,orig);
assert.deepEqual(colours,coloursOrig);
const zoomed=renderRoomSurface(mesh,geometry,5,0,true);
assert.deepEqual([zoomed.width,zoomed.height],[512,640]);
console.log('Shared optical skin light, focal alignment and bounded raster sampling passed');
