import {renderRoomSurface} from "../src/core/room-surface-projection";
import {supportHandAtTabletop} from "../src/core/hand-detector-support";
import {detectorHousing,roomTabletop} from "../src/core/room-geometry";
import {nearestSkinInFootprint} from "../src/core/lateral-detector-contact";
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {atlasTorsoDisplay,decodeRegionalMesh,poseRegionalMesh,withRegionalEnvelope,type RegionalRegistration} from '../src/core/regional-mesh';
import {buildSoftTissueEnvelope} from '../src/core/soft-tissue-envelope';
import {projectElbow} from '../src/core/mesh-elbow';
import {regionalDetectorCm,regionalStartingPatientY} from '../src/core/detector-workspace';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions';
import {surfaceTopology} from './pelvis-shared-candidate';

const raw=Uint8Array.from(await readFile('public/anatomy/regional/hand.bin'));
const registration=JSON.parse(await readFile('public/anatomy/regional/hand.json','utf8')) as RegionalRegistration;
const mesh={...decodeRegionalMesh(raw.buffer),registration};
const updated=withRegionalEnvelope(mesh),skin=updated.positions.subarray(mesh.positions.length);
assert.deepEqual(updated.positions.subarray(0,mesh.positions.length),mesh.positions);
assert.deepEqual(updated.layers.subarray(0,mesh.layers.length),mesh.layers);
const old=buildSoftTissueEnvelope(mesh.positions,mesh.layers,3);
const baseline={...updated,positions:Float32Array.from([...mesh.positions,...old]),layers:Uint16Array.from([...mesh.layers,...new Uint16Array(old.length/9).fill(mesh.structures)])};
function examiner(shell:Float32Array){
 const bin=(v:number)=>Math.floor(v/7),table=new Map<string,number[]>();
 for(let i=0;i<shell.length;i+=9){
  const q=[shell[i+1],shell[i+4],shell[i+7]],r=[shell[i+2],shell[i+5],shell[i+8]];
  for(let y=bin(Math.min(...q));y<=bin(Math.max(...q));y++)for(let z=bin(Math.min(...r));z<=bin(Math.max(...r));z++){
   const key=y+','+z;let bucket=table.get(key);if(!bucket){bucket=[];table.set(key,bucket);}bucket.push(i);
  }
 }
 return (x:number,y:number,z:number)=>{
  let hits=0;
  for(const i of table.get(bin(y)+','+bin(z))??[]){
   const ax=shell[i],ay=shell[i+1],az=shell[i+2],uy=shell[i+4]-ay,uz=shell[i+5]-az,vy=shell[i+7]-ay,vz=shell[i+8]-az;
   const d=uy*vz-uz*vy;if(Math.abs(d)<1e-9)continue;
   const u=((y-ay)*vz-(z-az)*vy)/d,v=(uy*(z-az)-uz*(y-ay))/d;
   if(u>=0&&v>=0&&u+v<=1&&ax+(shell[i+3]-ax)*u+(shell[i+6]-ax)*v>x)hits++;
  }
  return hits%2===1;
 };
}

// Intersect the native, labelled phalanges with transverse planes through
// their packed long axis. Evaluate the whole intervening column rather
// than treating projected overlap as proof of a physical bridge.
function section(shell:Float32Array,y:number){
 const cuts:number[][]=[];
 for(let i=0;i<shell.length;i+=9)for(const [a,b] of [[i,i+3],[i+3,i+6],[i+6,i]]){
  const u=shell[a+1],v=shell[b+1];
  if((u<=y)===(v<=y))continue;
  const t=(y-u)/(v-u);
  cuts.push([shell[a]+t*(shell[b]-shell[a]),shell[a+2]+t*(shell[b+2]-shell[a+2])]);
 }
 return cuts;
}
const collect=(test:(layer:number)=>boolean)=>{
 const points:number[]=[];
 for(let i=0;i<mesh.layers.length;i++)if(test(mesh.layers[i]))points.push(...mesh.positions.subarray(i*9,i*9+9));
 return Float32Array.from(points);
};
const digitNames=['thumb','index-finger','middle-finger','ring-finger','little-finger'];
const logOnly=process.argv.includes('--measure-only');
const digits=digitNames.map(name=>collect(l=>l<mesh.boneCount&&registration.bones[l].includes('phalanx-of-'+name)));
// An X/Y line is an exterior-to-exterior air path only if it
// intersects no triangle at any Z. Test the individual source triangles
// too, including ligament/capsule geometry (without a layer-wide fill).
function blocksVertical(shell:Float32Array){
 const bins=new Map<number,number[]>();
 for(let i=0;i<shell.length;i+=9){
  const y=[shell[i+1],shell[i+4],shell[i+7]];
  for(let row=Math.floor(Math.min(...y));row<=Math.floor(Math.max(...y));row++){
   let b=bins.get(row);if(!b){b=[];bins.set(row,b);}b.push(i);
  }
 }
 return (x:number,y:number)=>{
  for(const i of bins.get(Math.floor(y))??[]){
   const ax=shell[i],ay=shell[i+1],ux=shell[i+3]-ax,uy=shell[i+4]-ay,vx=shell[i+6]-ax,vy=shell[i+7]-ay;
   const d=ux*vy-uy*vx;if(Math.abs(d)<1e-9)continue;
   const u=((x-ax)*vy-(y-ay)*vx)/d,v=(ux*(y-ay)-uy*(x-ax))/d;
   if(u>=0&&v>=0&&u+v<=1)return true;
  }
  return false;
 };
}
function checkGapPaths(label:string,sourceShell:Float32Array,oldShell:Float32Array,newShell:Float32Array){
 const source=blocksVertical(sourceShell),before=blocksVertical(oldShell),after=blocksVertical(newShell);
 for(let pair=0;pair<4;pair++){
  const rows:{y:number;native:number;old:number;new:number}[]=[];
  for(let y=-75.631;y<=135;y+=.75){
   const A=section(digits[pair],y),B=section(digits[pair+1],y);
   if(!A.length||!B.length)continue;
   const ax=A.map(p=>p[0]),bx=B.map(p=>p[0]);
   const low=Math.min(Math.max(...ax),Math.max(...bx)),high=Math.max(Math.min(...ax),Math.min(...bx));
   if(high-low<.35)continue;
   const run=[0,0,0],best=[0,0,0];
   for(let x=low+.16;x<high;x+=.35){
    const native=!source(x,y);
    const air=[native,native&&!before(x,y),native&&!after(x,y)];
    for(let i=0;i<3;i++){run[i]=air[i]?run[i]+1:0;best[i]=Math.max(best[i],run[i]);}
   }
   rows.push({y,native:best[0]*.35,old:best[1]*.35,new:best[2]*.35});
  }
  const clearance=(k:'native'|'old'|'new')=>{
   const eligible=rows.filter(r=>r[k]>=1.05-1e-9).map(r=>r[k]);
   return {rows:eligible.length,narrowest:Math.min(...eligible),widest:Math.max(...eligible)};
  };
  const gaps={native:clearance('native'),old:clearance('old'),new:clearance('new')};
  const lost=rows.filter(r=>r.old>=1.05-1e-9&&r.new<1.05-1e-9);
  console.log(label,digitNames[pair],digitNames[pair+1],gaps,'lost',lost.length);
  if(!logOnly){
   assert.ok(gaps.new.rows>=gaps.old.rows+5,'Restore a source-supported opening for each digit pair');
   assert.ok(gaps.new.rows<=gaps.native.rows&&gaps.new.narrowest>=1.05-1e-9);
   assert.equal(lost.length,0,'Do not seal previously clear source sections');
  }
 }
}
checkGapPaths('neutral',mesh.positions,old,skin);
try{const topology=surfaceTopology(skin);console.log('topology',topology);assert.equal(topology.components,1);assert.ok(topology.triangles<230000);}catch(e){if(!logOnly)throw e;console.log(String(e));}
const hinge=registration.hinge!;
const target=registration.bones.flatMap((name,i)=>name.includes('phalanx')?[i]:[]);
const firstTissue=mesh.layers.findIndex(l=>l>=mesh.boneCount);
const dummy={triangles:[],medial:[0,0,0] as [number,number,number],lateral:[1,0,0] as [number,number,number]};
for(const view of ['PA','Oblique'] as const)for(const flexion of [0,20]){
 const p=RADIOGRAPHIC_POSITIONS.find(p=>p.id==='hand-'+view.toLowerCase())!;
 const [w,h]=regionalDetectorCm(p),detector={width:w*10,height:h*10},sid=p.exposure.sidCm*10;
 const y=regionalStartingPatientY('Hand'),x=view==='Oblique'&&flexion===20?-5:0;
 const poses=[baseline,updated].map(m=>poseRegionalMesh(m,'Hand',view,0,x,y,flexion,hinge.distalLayers,hinge.pivot,hinge.axis,hinge.distalDirection));
 const records=poses.map(pose=>{
  const shell=pose.positions.subarray(mesh.positions.length),ray=examiner(shell);
  const counts=Object.fromEntries(registration.bones.map(name=>[name,[0,0]]));
  let clip=0,minMargin=Infinity,minZ=Infinity,xRange=[Infinity,-Infinity],yRange=[Infinity,-Infinity],skinMin=Infinity,skinInDetectorMin=Infinity;
  for(let j=0;j<firstTissue*9;j+=3){
   const layer=pose.layers[Math.floor(j/9)],rec=counts[registration.bones[layer]];
   const [x,y,z]=pose.positions.subarray(j,j+3);rec[0]++;rec[1]+=Number(!ray(x,y+.0001871,z+.0002789));
   if(!target.includes(layer))continue;
   const m=sid/(sid-z),margin=Math.min(w*5-Math.abs(m*x),h*5-Math.abs(m*y));
   xRange=[Math.min(xRange[0],m*x),Math.max(xRange[1],m*x)];yRange=[Math.min(yRange[0],m*y),Math.max(yRange[1],m*y)];minMargin=Math.min(minMargin,margin);minZ=Math.min(minZ,z);clip+=Number(margin<0);
  }
  for(let i=2;i<shell.length;i+=3){
   skinMin=Math.min(skinMin,shell[i]);
   if(Math.abs(shell[i-2])<=w*5&&Math.abs(shell[i-1])<=h*5)skinInDetectorMin=Math.min(skinInDetectorMin,shell[i]);
  }
  return {clip,minMargin,minZ,xRange,yRange,skinMin,skinInDetectorMin,escaped:Object.entries(counts).filter(([,c])=>c[1]),total:Object.values(counts).reduce((n,c)=>n+c[0],0)};
 });
 console.log(view,flexion,JSON.stringify(records));
 if(!logOnly){
  assert.equal(records[1].escaped.length,0,'Contain every point of all 29 registered bones, including each tip and distal forearm');
  assert.equal(records[1].clip,0,'The manually centred wrist-flexed pose and both defaults retain all labelled phalanges');
  assert.ok(records[1].skinInDetectorMin>3&&records[1].minMargin>1,'Remain in front of the receptor with detector edge clearance');
  const dz=poses[1].positions[2]-poses[0].positions[2];
  assert.ok(Math.abs(dz)<5);
  for(let i=0;i<firstTissue*9;i++)
   assert.ok(Math.abs(poses[1].positions[i]-poses[0].positions[i]-(i%3===2?dz:0))<.00018,'Do not alter any relative bone positions or flexion');
 }
 const settings={view:'AP' as const,rotation:0,flexion,patientX:x,patientY:y,kVp:p.exposure.kVp,mAs:p.exposure.mAs,sidCm:p.exposure.sidCm,field:{x:0,y:0,...detector}};
 // Test the flexed digit gaps along the hand's own dorsal direction,
 // not as overlap in the radiograph. In PA the region has no room
 // rotation, so undo only the shared depth offset and the distal
 // rigid wrist rotation to bring the posed solids into that frame.
 if(view==='PA'&&flexion===20){
  const [ax,ay,az]=hinge.axis,[px,py,pz]=hinge.pivot,theta=-20*Math.PI/180,c=Math.cos(theta),s=Math.sin(theta);
  assert.ok(!hinge.distalLayers.includes(poses[0].layers[0]));
  const handFrame=poses.map(pose=>{
   const dz=pose.positions[2]-mesh.positions[2],local=new Float32Array(pose.positions.length);
   for(let i=0;i<local.length;i+=3){
    const u=pose.positions[i]-px,v=pose.positions[i+1]-y-py,w=pose.positions[i+2]-dz-pz,d=ax*u+ay*v+az*w;
    local[i]=px+u*c+(ay*w-az*v)*s+ax*d*(1-c);
    local[i+1]=py+v*c+(az*u-ax*w)*s+ay*d*(1-c);
    local[i+2]=pz+w*c+(ax*v-ay*u)*s+az*d*(1-c);
   }
   return local;
  });
  checkGapPaths('20° flexion',handFrame[1].subarray(0,mesh.positions.length),handFrame[0].subarray(mesh.positions.length),handFrame[1].subarray(mesh.positions.length));
 }
 const opaque=atlasTorsoDisplay(poses[1],updated.registration!,true,1);
 const internal=atlasTorsoDisplay(poses[1],updated.registration!,true,0);
 assert.equal(opaque.positions.length,0,'Opaque positioning must not show source connective tips');
 assert.deepEqual(opaque.skin.positions,poses[1].positions.subarray(mesh.positions.length));
 assert.deepEqual(opaque.skin.positions,internal.skin.positions);
 assert.deepEqual(internal.positions,poses[1].positions.subarray(0,mesh.positions.length));
 const [a,b]=poses.map(q=>projectElbow(dummy,settings,q,detector));
 assert.deepEqual(b.fieldMask,a.fieldMask);
 assert.ok(b.lineIntegral.some((v,i)=>Math.abs(v-a.lineIntegral[i])>.1));
}

// Actual PA and oblique poses can touch different finite hardware. Check
// both footprints, and compare unchanged collimation with the shifted rays.
for(const id of ['hand-pa','hand-oblique']){
 const p=RADIOGRAPHIC_POSITIONS.find(p=>p.id===id)!;
 const [width,height]=regionalDetectorCm(p).map(v=>10*v);
 const g={detectorWidthMm:width,detectorHeightMm:height,beam:p.beam};
 const blocks=[detectorHousing(g),roomTabletop(g,false)];
 const depths=(a:Float32Array)=>blocks.map(s=>{
  const q=nearestSkinInFootprint(a,s);
  return q?q[2]-s.centre[2]-s.size[2]/2:Infinity;
 });
 let moved=0;
 for(const rotation of [-45,-25,0,25,45])for(const [x,y] of [[0,0],[-50,65],[50,-65],[-100,100],[100,-100]]){
  const raw=poseRegionalMesh(updated,'Hand',p.projection,rotation,x,y);
  const old=depths(raw.positions);
  const {pose,correctionMm}=supportHandAtTabletop(raw,id,g);
  assert.ok(Math.abs(correctionMm-Math.max(0,.25-Math.min(...old)))<1e-7);
  assert.ok(depths(pose.positions).every(d=>d>=.2499));
  if(!correctionMm){assert.equal(pose,raw);continue;}
  moved++;
  assert.equal(pose.layers,raw.layers);
  for(let i=0;i<raw.positions.length;i+=3){
   const a=raw.positions,b=pose.positions;
   if(a[i]!==b[i]||a[i+1]!==b[i+1]||Math.abs(b[i+2]-a[i+2]-correctionMm)>1e-4)throw Error('Hand pose changed shape during support correction');
  }
  if((id==='hand-pa'&&rotation===25&&x===-50)||(id==='hand-oblique'&&rotation===0&&x===0)){
   if(id==='hand-pa')assert.ok(old[0]<-20&&old[1]<0);
   else assert.ok(old[0]>0&&old[1]<-9,'Default oblique must reproduce a tabletop-only collision');
   assert.equal(supportHandAtTabletop(raw,'wrist-pa',g).pose,raw);
   assert.equal(supportHandAtTabletop(raw,id,{...g,beam:'horizontal'}).pose,raw);
   const dummy={triangles:[],medial:[0,0,0] as [number,number,number],lateral:[1,0,0] as [number,number,number]};
   const settings={view:'AP' as const,rotation,flexion:0,patientX:x,patientY:y,kVp:p.exposure.kVp,mAs:p.exposure.mAs,sidCm:p.exposure.sidCm,tubeAngleDeg:p.tubeAngleDeg,field:{x:0,y:0,width,height}};
   const before=projectElbow(dummy,settings,raw,{width,height});
   const after=projectElbow(dummy,settings,pose,{width,height});
   assert.deepEqual(before.fieldMask,after.fieldMask);
   const changed=before.lineIntegral.filter((v,i)=>Math.abs(v-after.lineIntegral[i])>.12).length;
   assert.ok(changed>500);
   console.log(id,old.map(v=>v.toFixed(2)),depths(pose.positions).map(v=>v.toFixed(2)),{changed});
  }
 }
 const hinge=updated.registration?.hinge;
 assert.ok(hinge,'Check the hand’s registered articulation as well as rigid rotation');
 for(const flexion of [-35,20,60]){
  const raw=poseRegionalMesh(updated,'Hand',p.projection,25,-50,65,flexion,hinge.distalLayers,hinge.pivot,hinge.axis,hinge.distalDirection);
  const {pose,correctionMm}=supportHandAtTabletop(raw,id,g);
  assert.ok(depths(pose.positions).every(d=>d>=.2499));
  // Articulation must be preserved: the post-hinge correction is a single
  // common Z translation across every hand and forearm vertex.
  for(let i=2;i<raw.positions.length;i+=3)if(Math.abs(pose.positions[i]-raw.positions[i]-correctionMm)>1e-4)throw Error('Support must not alter joint flexion');
 }
 const neutral=poseRegionalMesh(updated,'Hand',p.projection,0,0,0);
 if(id==='hand-pa')assert.equal(supportHandAtTabletop(neutral,id,g).pose,neutral);
 assert.ok(moved>5);
}

// Recreate both earlier envelopes without modifying any source triangles.
// The label opt-in alone is disabled for the measured seed(s).
const noSplit=(labels:string[])=>withRegionalEnvelope({...mesh,registration:{...registration,
 muscles:registration.muscles.map(n=>labels.includes(n)?'legacy-'+n:n)}});
const previousMesh=noSplit(['ta2-2491.l','ta2-2487.l']);
const firstBridgeFix=noSplit(['ta2-2487.l']);
const oblique=RADIOGRAPHIC_POSITIONS.find(p=>p.id==='hand-oblique')!;
const [width,height]=regionalDetectorCm(oblique).map(v=>10*v),sid=10*oblique.exposure.sidCm;
const supportGeometry={detectorWidthMm:width,detectorHeightMm:height,beam:oblique.beam};
const opticalGeometry={...supportGeometry,sidMm:sid,sourceDistanceMm:sid,tubeAngleDeg:oblique.tubeAngleDeg,field:{x:0,y:0,width:100,height:100}};
const bridgeSettings={view:'AP' as const,rotation:0,flexion:0,patientX:0,patientY:0,kVp:oblique.exposure.kVp,mAs:oblique.exposure.mAs,sidCm:sid/10,tubeAngleDeg:oblique.tubeAngleDeg,field:{x:0,y:0,width,height}};
const [legacy,first,candidate]=[previousMesh,firstBridgeFix,updated].map(m=>{
 const {pose,correctionMm}=supportHandAtTabletop(poseRegionalMesh(m,'Hand',oblique.projection,0,0,0),oblique.id,supportGeometry);
 const preview=renderRoomSurface(atlasTorsoDisplay(pose,m.registration!,true,1),opticalGeometry);
 const detector=projectElbow(dummy,bridgeSettings,pose,{width,height});
 return {pose,correctionMm,preview,detector};
});
assert.equal(candidate.correctionMm,legacy.correctionMm);
assert.deepEqual(candidate.pose.positions.subarray(0,mesh.positions.length),legacy.pose.positions.subarray(0,mesh.positions.length),'The bridge fix must not move or delete native structures');
assert.deepEqual(candidate.detector.fieldMask,legacy.detector.fieldMask);
assert.ok(candidate.preview.visible/legacy.preview.visible>.97,'Preserve the rest of the oblique silhouette');
for(const [x,y] of [[108,31],[108,32],[110,32],[108,36],[110,36]]){
 const i=y*width+x;
 assert.equal(legacy.preview.data[i*4+3],255);
 assert.ok(legacy.detector.lineIntegral[i]>.015);
 assert.equal(candidate.preview.data[i*4+3],0);
 assert.equal(candidate.detector.lineIntegral[i],0);
}
assert.equal(candidate.correctionMm,first.correctionMm);
for(const [x,y] of [[105,41],[108,41],[108,42]]){
 const i=y*width+x;
 assert.equal(first.preview.data[i*4+3],255,'First fix did not clear the second band');
 assert.ok(first.detector.lineIntegral[i]>.01,'Expected prior skin attenuation in lower band');
 assert.equal(candidate.preview.data[i*4+3],0);
 assert.equal(candidate.detector.lineIntegral[i],0);
}
const proximal=54*width+108;
assert.equal(first.preview.data[proximal*4+3],255);
assert.equal(candidate.preview.data[proximal*4+3],255,'Retain the continuous proximal soft-tissue region');
console.log('Default oblique: eight formerly artificial bridge rays are air, including three from the residual band');
