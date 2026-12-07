import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Box3,Triangle,Vector3} from 'three';
import {detectorHousing} from '../src/core/room-geometry';
import {gunzipSync} from 'node:zlib';
import {atlasTorsoDisplay,defaultChestSource,fullFrontalChestExterior,loadRegisteredChestCandidate,poseRegionalMesh} from '../src/core/regional-mesh';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';

const dir='public/anatomy/radregistry-chest';
const [bytes,metadata]=await Promise.all([readFile(dir+'/chest.meshpack.bin'),readFile(dir+'/chest.json','utf8')]);
const mesh=await loadRegisteredChestCandidate(new File([new Uint8Array(gunzipSync(bytes))],'chest.bin'),new File([metadata],'chest.json'));
const reg=mesh.registration!,skinLayer=reg.materials!.indexOf('envelope');
assert.equal(reg.muscles[skinLayer-mesh.boneCount],'skin');
const skin:number[]=[];
const edges=new Map<string,number>();
const vertices=new Map<string,number>();
for(let i=0;i<mesh.layers.length;i++)if(mesh.layers[i]===skinLayer){
 const ids:number[]=[];
 for(const corner of [0,3,6]){
  const j=i*9+corner;
  const k=[mesh.positions[j],mesh.positions[j+1],mesh.positions[j+2]].join(',');
  let id=vertices.get(k);if(id===undefined){id=vertices.size;vertices.set(k,id);}
  ids.push(id);
 }
 for(let j=0;j<3;j++){
  const x=ids[j],y=ids[(j+1)%3];
  assert.notEqual(x,y);
  const k=Math.min(x,y)+','+Math.max(x,y);
  edges.set(k,(edges.get(k)??0)+1);
 }
 skin.push(i);
}
assert.ok(skin.length>200_000);
assert.equal(edges.size*2,skin.length*3);
assert.ok([...edges.values()].every(n=>n===2),'The hosted exterior should not have a cropped open edge');
const housing=detectorHousing({detectorWidthMm:350,detectorHeightMm:430});
const corner=(s:number)=>new Vector3(...housing.centre.map((v,k)=>v+s*housing.size[k]/2) as [number,number,number]);
const detector=new Box3(corner(-1),corner(1)),triangle=new Triangle();
for(const [id,projection] of [['chest-pa-erect','PA erect'],['chest-ap','AP']]){
 assert.equal(defaultChestSource(projection),'radregistry');
 assert.equal(RADIOGRAPHIC_POSITIONS.find(p=>p.id===id)?.projection,projection);
 for(const [yaw,x,y] of [[0,0,0],[-15,-32,-38],[15,32,38]]){
  const pose=poseRegionalMesh(mesh,'Chest',projection,yaw,x,y);
  const old=atlasTorsoDisplay(pose,reg,false,1);
  const full=fullFrontalChestExterior(pose,reg,projection,1)!;
  let min=Infinity,max=-Infinity,panelDepth=Infinity;
  let j=0;
  for(const i of skin){
   let withinZ=false;
   for(const k of [0,3,6]){
    const n=i*9+k;
    for(let c=0;c<3;c++)assert.equal(full.skin.positions[j+c],pose.positions[n+c],'Room must use precisely the posed vertices passed to the acquisition');
    const [px,py,pz]=[full.skin.positions[j],full.skin.positions[j+1],full.skin.positions[j+2]];
    min=Math.min(min,py);max=Math.max(max,py);
    if(Math.abs(px)<=185&&Math.abs(py)<=225)panelDepth=Math.min(panelDepth,pz);
    withinZ||=pz<=detector.max.z;
    j+=3;
   }
   if(withinZ){
    const start=j-9;
    triangle.a.fromArray(full.skin.positions,start);
    triangle.b.fromArray(full.skin.positions,start+3);
    triangle.c.fromArray(full.skin.positions,start+6);
    assert.ok(!detector.intersectsTriangle(triangle),'The full source skin must not intersect the finite receptor housing in these poses');
   }
  }
  assert.equal(j,full.skin.positions.length);
  assert.equal(full.positions.length,0);
  assert.ok(full.skin.positions.length>3*old.skin.positions.length&&min<-1300&&max>400);
  assert.ok(panelDepth>0,'The finite receptor housing must remain behind the sampled skin in the checked poses');
  console.log(id,yaw,{triangles:skin.length,cropped:old.skin.positions.length/9,span:[min,max],panelDepth});
 }
 const p=poseRegionalMesh(mesh,'Chest',projection,0,0,0);
 assert.equal(fullFrontalChestExterior(p,reg,projection,0),null);
 assert.equal(fullFrontalChestExterior(p,{...reg,sourceKind:'registered-ct-candidate'},projection,1),null);
 assert.equal(fullFrontalChestExterior(p,reg,'Lateral erect',1),null);
}
