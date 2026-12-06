import assert from 'node:assert/strict';
import type {RegionalMesh,RegionalRegistration} from '../src/core/regional-mesh';

export function selectOpenPelvis(parent:RegionalMesh&{registration:RegionalRegistration}){
 assert.match(parent.registration.source??'',/^Open Anatomy 3D \/ BodyParts3D/);
 assert.equal(parent.registration.licence,'CC BY 4.0');
 const names=[...parent.registration.bones,...parent.registration.muscles];
 const bones=['spine_lumbar','pelvis','femur_l','femur_r'];
 const tissue=['skin','bladder','colon','small_intestine','abdominal_muscles','back_muscles_l','back_muscles_r'];
 const selected=[...bones,...tissue].map(name=>names.indexOf(name));
 assert.ok(selected.every(v=>v>=0));
 const pos:number[]=[],layerIds:number[]=[];
 for(let i=0;i<parent.layers.length;i++){
  const layer=selected.indexOf(parent.layers[i]);
  if(layer<0)continue;
  // The parent pack uses a centre of y=1065 mm in this atlas. Translate all
  // selected anatomy together to the candidate pelvic centre, y=930 mm.
  for(let j=0;j<9;j++)pos.push(parent.positions[i*9+j]+(j%3===1?135:0));
  layerIds.push(layer);
 }
 const openPelvis:RegionalMesh={
  positions:Float32Array.from(pos),layers:Uint16Array.from(layerIds),structures:selected.length,boneCount:bones.length,
  registration:{region:'Pelvis',bones,muscles:tissue,materials:selected.map(i=>parent.registration.materials![i])},
 };
 return openPelvis;
}
