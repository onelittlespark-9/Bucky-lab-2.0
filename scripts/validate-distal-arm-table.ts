import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decodeRegionalMesh,poseRegionalMesh,withRegionalEnvelope,type RegionalRegistration} from '../src/core/regional-mesh';
import {nearestSkinInFootprint} from '../src/core/lateral-detector-contact';
import {MESH_TABLE_MARGIN_MM,supportMeshOnTable} from '../src/core/mesh-table-support';
import {detectorHousing,roomTabletop} from '../src/core/room-geometry';
import {projectElbow,type ElbowSettings} from '../src/core/mesh-elbow';

let checked=0;
for(const region of ['Wrist','Forearm','Hand'] as const){
 const root='public/anatomy/regional/'+region.toLowerCase();
 const registration=JSON.parse(readFileSync(root+'.json','utf8')) as RegionalRegistration;
 assert.equal(registration.region,region);
 const mesh=withRegionalEnvelope({...decodeRegionalMesh(Uint8Array.from(readFileSync(root+'.bin')).buffer),registration});
 const hinge=registration.hinge;
 const w=region==='Forearm'?300:180,h=region==='Forearm'?400:240;
 const g={beam:'vertical' as const,detectorWidthMm:w,detectorHeightMm:h};
 const equipment=[detectorHousing(g),roomTabletop(g,false)];
 const gaps=(pose:ReturnType<typeof poseRegionalMesh>)=>equipment.map(box=>(nearestSkinInFootprint(pose.positions,box)?.[2]??Infinity)-(box.centre[2]+box.size[2]/2));
 const raw=(view:string,rotation=0,flexion=0,x=0,y=0)=>poseRegionalMesh(mesh,region,view,rotation,x,y,flexion,hinge?.distalLayers,hinge?.pivot,hinge?.axis,hinge?.distalDirection);
 const views=region==='Wrist'?['PA','Lateral']:region==='Hand'?['PA','Oblique']:['Lateral'];
 for(const view of views){
  const neutral=raw(view);
  if(region==='Hand'&&view==='Oblique'){
   const {pose}=supportMeshOnTable(neutral,g);
   assert.ok(gaps(neutral)[0]>1&&gaps(neutral)[1]<-9,'Default oblique intersects the table, not the raised detector housing');
   assert.ok(Math.abs(gaps(pose)[1]-MESH_TABLE_MARGIN_MM)<.001);
   assert.ok(gaps(pose)[0]>1);
   // Clearance must not trade a default collision for clipped fingers.
   for(let i=0;i<pose.positions.length;i+=9){
    if(pose.layers[i/9]>=mesh.boneCount||!registration.bones[pose.layers[i/9]].includes('phalanx'))continue;
    for(let j=i;j<i+9;j+=3){
     const magnification=1100/(1100-pose.positions[j+2]);
     assert.ok(w/2-Math.abs(magnification*pose.positions[j])>5);
     assert.ok(h/2-Math.abs(magnification*pose.positions[j+1])>5);
    }
   }
  }else assert.equal(supportMeshOnTable(neutral,g).pose,neutral);
  for(const rotation of [-45,-25,0,25,45])for(const f of hinge?[-35,0,25,60]:[0])
  for(const x of [-100,0,100])for(const y of [-100,0,100]){
   const input=raw(view,rotation,f,x,y),{pose,correctionMm}=supportMeshOnTable(input,g);
   const expected=Math.max(0,MESH_TABLE_MARGIN_MM-Math.min(...gaps(input)));
   assert.ok(Math.abs(correctionMm-expected)<1e-5);
   assert.ok(Math.min(...gaps(pose))>=MESH_TABLE_MARGIN_MM-.001);
   if(!expected)assert.equal(pose,input);
   else{
    assert.equal(pose.layers,input.layers);
    assert.equal(pose.colours,input.colours);
    for(let i=0;i<input.positions.length;i+=3){
     assert.equal(pose.positions[i],input.positions[i]);
     assert.equal(pose.positions[i+1],input.positions[i+1]);
     assert.ok(Math.abs(pose.positions[i+2]-input.positions[i+2]-correctionMm)<.001);
    }
   }
   checked++;
  }
  // Each witness includes the same deliberate malposition before and after.
  const neutralOblique=region==='Hand'&&view==='Oblique';
  const rotation=neutralOblique||region==='Hand'?0:region==='Forearm'?45:-25;
  const f=region==='Wrist'?-35:0,patientY=neutralOblique?0:100;
  const input=raw(view,rotation,f,0,patientY),{pose,correctionMm}=supportMeshOnTable(input,g);
  const supportIndex=neutralOblique?1:0;
  assert.ok(gaps(input)[supportIndex]<(neutralOblique?-9:-20)&&Math.abs(gaps(pose)[supportIndex]-MESH_TABLE_MARGIN_MM)<.001);
  const settings:ElbowSettings={view:'AP',rotation,flexion:f,patientX:0,patientY,kVp:region==='Hand'?52:region==='Wrist'?55:57,mAs:2,sidCm:110,
   field:{x:10,y:10,width:w-20,height:h-20},detector:{grid:false,seed:2,quantumNoise:false}};
  const detector={width:w,height:h},dummy={triangles:[],medial:[0,0,0] as [number,number,number],lateral:[1,0,0] as [number,number,number]};
  const a=projectElbow(dummy,settings,input,detector),b=projectElbow(dummy,settings,pose,detector);
  assert.deepEqual(a.fieldMask,b.fieldMask);
  const changed=b.lineIntegral.reduce((n,v,i)=>n+Number(Math.abs(v-a.lineIntegral[i])>.01),0);
  assert.ok(changed>1000);
  console.log(region,view,{before:gaps(input),after:gaps(pose),correctionMm,changed});
 }
 const outside=raw(views[0],25,0,2000);
 assert.equal(supportMeshOnTable(outside,g).pose,outside);
}
console.log('Checked',checked,'shared distal arm poses');
