import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {FRONTAL_HOUSING_MARGIN_MM,supportRegisteredFrontalChest} from '../src/core/frontal-chest-support';
import {nearestSkinInFootprint} from '../src/core/lateral-detector-contact';
import {projectElbow,type ElbowModel,type ElbowSettings} from '../src/core/mesh-elbow';
import {atlasTorsoDisplay,fullFrontalChestExterior,loadRegisteredChestCandidate,poseRegionalMesh} from '../src/core/regional-mesh';
import {detectorHousing} from '../src/core/room-geometry';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';

const root='public/anatomy/radregistry-chest';
const mesh=await loadRegisteredChestCandidate(new File([Uint8Array.from(gunzipSync(readFileSync(root+'/chest.meshpack.bin')))],'chest.bin'),
 new File([readFileSync(root+'/chest.json')],'chest.json'));
const registration=mesh.registration!,kind=registration.sourceKind;
const empty:ElbowModel={triangles:[],medial:[0,0,0],lateral:[1,0,0]};
const width=350,height=430;
const geometry={detectorWidthMm:width,detectorHeightMm:height,beam:'horizontal' as const},housing=detectorHousing(geometry);
const gap=(p:ReturnType<typeof poseRegionalMesh>)=>(nearestSkinInFootprint(p.positions,housing)?.[2]??Infinity)-housing.centre[2]-housing.size[2]/2;
let checked=0;
for(const [id,turned] of [['chest-pa-erect',-45],['chest-ap',30]] as const){
 const pos=RADIOGRAPHIC_POSITIONS.find(p=>p.id===id)!;
 const {projection,exposure}=pos;
 const raw=(yaw=0,x=0,y=0)=>poseRegionalMesh(mesh,'Chest',projection,yaw,x,y);
 const solve=(pose:ReturnType<typeof raw>)=>supportRegisteredFrontalChest(pose,geometry,projection,kind);
 const neutral=raw();
 assert.equal(solve(neutral).pose,neutral);
 assert.equal(gap(neutral),8);
 let corrected=0,max=0;
 for(const yaw of [-45,-30,-15,0,15,30,45])for(const x of [-100,-60,0,60,100])for(const y of [-100,0,100]){
  const original=raw(yaw,x,y),depth=gap(original),{pose,correctionMm}=solve(original);
  assert.ok(Math.abs(correctionMm-Math.max(0,FRONTAL_HOUSING_MARGIN_MM-depth))<1e-5);
  assert.ok(gap(pose)>=FRONTAL_HOUSING_MARGIN_MM-.001);
  if(correctionMm){
   max=Math.max(max,correctionMm);corrected++;
   assert.equal(pose.layers,original.layers);
   for(let i=0;i<pose.positions.length;i+=3){
    assert.equal(pose.positions[i],original.positions[i]);
    assert.equal(pose.positions[i+1],original.positions[i+1]);
    assert.ok(Math.abs(pose.positions[i+2]-original.positions[i+2]-correctionMm)<.001);
   }
  }else assert.equal(pose,original);
  checked++;
 }
 assert.ok(corrected>=30&&max>40);
 const input=raw(turned),{pose,correctionMm}=solve(input);
 assert.ok(gap(input)<-10&&Math.abs(gap(pose)-FRONTAL_HOUSING_MARGIN_MM)<.001);
 const closed=fullFrontalChestExterior(pose,registration,projection,1)!;
 const cropped=atlasTorsoDisplay(pose,registration,false,1);
 // Both room options read the resolved vertices instead of a display-only shift.
 assert.ok(closed.skin.positions.length>cropped.skin.positions.length);
 const skin=registration.materials!.indexOf('envelope');
 for(let i=0,j=0;i<pose.layers.length;i++)if(pose.layers[i]===skin){
  for(let q=0;q<9;q++)assert.equal(closed.skin.positions[j++],pose.positions[i*9+q]);
 }
 const settings:ElbowSettings={view:'AP',rotation:turned,patientX:0,patientY:0,flexion:0,kVp:exposure.kVp,mAs:exposure.mAs,sidCm:exposure.sidCm,
  field:{x:10,y:35,width:315,height:365},detector:{grid:!!exposure.grid,seed:1,quantumNoise:false,scatterModel:'transmitted-single-scatter'}};
 const [before,after]=[input,pose].map(p=>projectElbow(empty,settings,p,{width,height}));
 assert.deepEqual(after.fieldMask,before.fieldMask);
 const rays=after.lineIntegral.reduce((n,v,i)=>n+Number(Math.abs(v-before.lineIntegral[i])>.015),0);
 assert.ok(rays>2000);
 for(const source of [undefined,'registered-ct-candidate','lateral-pose-review']){
  assert.equal(supportRegisteredFrontalChest(input,geometry,projection,source).pose,input);
 }
 assert.equal(supportRegisteredFrontalChest(input,geometry,'Lateral erect',kind).pose,input);
 assert.equal(supportRegisteredFrontalChest(input,{...geometry,beam:'vertical'},projection,kind).pose,input);
 console.log(id,{corrected,max,before:gap(input),after:gap(pose),correctionMm,rays});
}
assert.equal(checked,210);
