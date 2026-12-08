import assert from 'node:assert/strict';
import {Box3,Ray,Vector3} from 'three';
import {readFile} from 'node:fs/promises';
import {decodeRegionalMesh,withRegionalEnvelope,type RegionalRegistration} from '../src/core/regional-mesh';
import {DETECTOR,detectorLocal,hipBeamPath,hipDeckCoverage,hipLandmarks,oppositeHipFemur,hipPatientPoint,initialHipSetup,projectHipDetector,referenceHipSetup,setupGeometry,trolleyPoint,TROLLEY_DECK,turn,type V} from '../src/core/adapted-hip';
import {hipOppositeFemurCoverage} from "../src/core/adapted-hip-femur";
import {hipDetectorSurface,hipOpticalFrame,renderHipDetector} from "../src/core/adapted-hip-optics";
import {renderRoomSurface} from "../src/core/room-surface-projection";
import {roomSurfaceNormals} from "../src/core/room-surface-normals";
const dir='public/anatomy/regional/hip';
const bin=await readFile(dir+'.bin'),registration=JSON.parse(await readFile(dir+'.json','utf8')) as RegionalRegistration;
const mesh=withRegionalEnvelope({...decodeRegionalMesh(bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.byteLength) as ArrayBuffer),registration});
function near(a:number,b:number){assert.ok(Math.abs(a-b)<1e-6,`${a} ≠ ${b}`);}
function pair(a:number[],b:number[]){assert.equal(a.length,b.length);a.forEach((v,i)=>near(v,b[i]));}
for(const side of ['Left','Right'] as const){
 const m=hipLandmarks(mesh,side),start=initialHipSetup(side,m),ref=referenceHipSetup(side,m);
 const a=setupGeometry(ref,side,m),bad=setupGeometry(start,side,m);
 assert.ok(bad.targetError>20&&bad.incidence>15,'Exercise must start misaligned');
 assert.ok(Math.abs(ref.tubeYaw)<57&&Math.abs(ref.tubeZ)<900&&Math.abs(ref.receiverZ)<900);
 assert.ok(a.sid>700&&a.sid<1400,'Reference position should fit the virtual room');
 for(const n of [a.targetError,a.detectorError,a.incidence,a.neckError])near(n,0);
 assert.equal(a.ray[1],0,'True cross-table central ray is horizontal');
 assert.equal(a.towardSource[1],0,'An upright detector has a horizontal normal');
 assert.ok(Math.sign(a.target[0])===(side==='Left'?1:-1));
 const apex:V=[m.head[0]+m.midline,m.head[2],m.head[1]];
 pair(hipPatientPoint(apex,ref,m),a.target);
 pair(projectHipDetector(detectorLocal(a.target,a),a),[0,0]);
 const trolleyOnly={...ref,x:ref.x+36,height:ref.height+32,z:ref.z+22,yaw:18};
 const moved=setupGeometry(trolleyOnly,side,m);
 assert.deepEqual(moved.centre,a.centre);assert.deepEqual(moved.source,a.source);
 assert.deepEqual(moved.ray,a.ray);assert.deepEqual(moved.impact,a.impact);
 assert.notDeepEqual(moved.target,a.target);
 assert.ok(moved.targetError>=32,'Raised patient must miss the fixed beam by at least the height shift');
 const p:V=[m.midline,-20,m.posterior];pair(hipPatientPoint(p,trolleyOnly,m),trolleyPoint([0,0,-20],trolleyOnly));
 const a2=hipPatientPoint([m.midline+55,-135,m.posterior+44],trolleyOnly,m),p2=hipPatientPoint(p,trolleyOnly,m);
 near(Math.hypot(...a2.map((x,i)=>x-p2[i])),Math.hypot(55,-115,44)); // rigid trolley
 const detectorOnly={...ref,receiverYaw:ref.receiverYaw+22,receiverY:ref.receiverY+35};
 const movedDetector=setupGeometry(detectorOnly,side,m);
 assert.deepEqual(movedDetector.source,a.source);assert.deepEqual(movedDetector.target,a.target);
 assert.equal(movedDetector.ray[1],0);near(movedDetector.detectorError,35);near(movedDetector.incidence,22);
 const tubeOnly=setupGeometry({...ref,tubeYaw:ref.tubeYaw+10,tubeY:ref.tubeY+25},side,m);
 assert.deepEqual(tubeOnly.target,a.target);assert.deepEqual(tubeOnly.centre,a.centre);
 assert.ok(tubeOnly.targetError>25&&tubeOnly.detectorError>30);
 const opposite=oppositeHipFemur(mesh,side);
 const alignedPath=hipBeamPath(ref,a,m,opposite);
 assert.ok(alignedPath?.oppositeFemur,'Geometrically centred pose still projects through the opposite femur');
 assert.equal(alignedPath.deck,null);
 const coverage=hipDeckCoverage(ref,a)!;
 assert.equal(coverage.total,300*240);
 assert.equal(coverage.blocked,1684,'A centred beam can miss the deck while its lower panel sightlines hit');
 assert.equal(coverage.mask[120*300+150],0);
 assert.ok(coverage.mask.slice(230*300).some(n=>n===1),'Deck must show on lower detector rows');
 for(const setup of [ref,{...ref,height:650},{...ref,height:900,x:18,z:-22,yaw:15},{...ref,height:970,receiverYaw:ref.receiverYaw+12}]){
  const g=setupGeometry(setup,side,m),map=hipDeckCoverage(setup,g)!;
  const deck=new Box3(new Vector3(...TROLLEY_DECK.min),new Vector3(...TROLLEY_DECK.max));
  const local=(p:V)=>new Vector3(...turn([p[0]-setup.x,p[1]-setup.height,p[2]-setup.z],-setup.yaw));
  const source=local(g.source),crossing=new Vector3();
  let checked=0;
  for(let y=0;y<240;y++)for(let x=0;x<300;x++){
   const panel=g.centre.map((v,i)=>v+g.horizontal[i]*(x+.5-150)+(i===1?119.5-y:0)) as V;
   const delta=local(panel).sub(source),testRay=new Ray(source,delta.clone().normalize());
   const entry=testRay.intersectBox(deck,crossing);
   const intersects=deck.containsPoint(source)||!!entry&&entry.distanceTo(source)<=delta.length();
   assert.equal(map.mask[y*300+x],Number(intersects));
   checked+=Number(intersects);
  }
  assert.equal(map.blocked,checked);
  if(setup.height===650)assert.equal(checked,0);
  if(setup.height===900)assert.ok(checked>coverage.blocked);
 }

 const origin=new Vector3(...a.source),ray=new Ray(origin,new Vector3(...a.ray)),limit=origin.distanceTo(new Vector3(...a.impact!));
 let independentlyMeasured=Infinity;
 const testPoint=new Vector3();
 for(let i=0;i<opposite.length;i+=9){
  const triangle=[0,3,6].map(k=>new Vector3(...hipPatientPoint([opposite[i+k],opposite[i+k+1],opposite[i+k+2]],ref,m)));
  const entry=ray.intersectTriangle(triangle[0],triangle[1],triangle[2],false,testPoint);
  if(entry&&entry.distanceTo(origin)<=limit)independentlyMeasured=Math.min(independentlyMeasured,entry.distanceTo(origin));
 }
 near(origin.distanceTo(new Vector3(...alignedPath.oppositeFemur)),independentlyMeasured);
 const raised={...ref,height:Math.ceil(ref.tubeY+23),yaw:15,x:18,z:-22};
 const raisedGeometry=setupGeometry(raised,side,m);
 const deck=hipBeamPath(raised,raisedGeometry,m,opposite);
 assert.ok(deck?.deck,'Raising the deck into the fixed horizontal ray is detected');
 assert.equal(deck.oppositeFemur,null);
 const local=turn([deck.deck[0]-raised.x,deck.deck[1]-raised.height,deck.deck[2]-raised.z],-raised.yaw);
 assert.ok(local.every((v,i)=>v>=TROLLEY_DECK.min[i]-1e-6&&v<=TROLLEY_DECK.max[i]+1e-6));
 near(Math.min(...local.flatMap((v,i)=>[Math.abs(v-TROLLEY_DECK.min[i]),Math.abs(v-TROLLEY_DECK.max[i])])),0);
 assert.deepEqual(raisedGeometry.source,a.source);
 assert.deepEqual(raisedGeometry.impact,a.impact);
 const higher={...raised,height:raised.height+65};
 assert.deepEqual(hipBeamPath(higher,setupGeometry(higher,side,m),m,opposite),{deck:null,oppositeFemur:null});
 const miss={...ref,receiverY:ref.receiverY+130};
 assert.equal(hipBeamPath(miss,setupGeometry(miss,side,m),m,opposite),null,'An infinite plane hit outside the panel is not checked');
 assert.equal(hipBeamPath(ref,{...a,impact:null},m,opposite),null);
 assert.equal(hipDeckCoverage(miss,setupGeometry(miss,side,m)),null);
 assert.equal(hipDeckCoverage(ref,{...a,sid:-1}),null);
 const sign=side==='Left'?1:-1;
 // With mock triangles beyond the panel, the finite segment never reports a hit.
 const surfaceX=a.impact![0]+sign*50+m.midline;
 const fake=new Float32Array([surfaceX,a.impact![2]-200,m.posterior+30,surfaceX,a.impact![2]+300,m.posterior+30,surfaceX,a.impact![2]+50,m.posterior+240]);
 assert.equal(hipBeamPath(ref,a,m,fake)?.oppositeFemur,null);
 const exact=hipOppositeFemurCoverage(ref,a,m,opposite)!;
 assert.ok(exact.covered>=16950&&exact.covered<=16953);
 assert.equal(exact.mask[120*300+150],1);
 const offCentre={...ref,height:800},offCentreG=setupGeometry(offCentre,side,m);
 assert.equal(hipBeamPath(offCentre,offCentreG,m,opposite)?.oppositeFemur,null);
 assert.equal(hipOppositeFemurCoverage(offCentre,offCentreG,m,opposite)?.covered,17104);
 assert.equal(hipOppositeFemurCoverage(miss,setupGeometry(miss,side,m),m,opposite),null);
 const vertex=(x:number,y:number,d:number)=>{
  const world=a.centre.map((v,i)=>v+x*a.horizontal[i]+d*a.towardSource[i]+(i===1?y:0)) as V;
  const local=turn(world.map((v,i)=>v-[ref.x,ref.height,ref.z][i]) as V,-ref.yaw);
  return [local[0]+m.midline,local[2],local[1]+m.posterior];
 };
 const tri=(depths:number[])=>new Float32Array([...vertex(-65,-40,depths[0]),...vertex(48,-30,depths[1]),...vertex(0,60,depths[2])]);
 for(const outOfSlab of [tri([-40,-40,-40]),tri([a.sid+40,a.sid+40,a.sid+40])])
  assert.equal(hipOppositeFemurCoverage(ref,a,m,outOfSlab)?.covered,0,'Bone outside the finite segment is excluded');
 const spanning=tri([-40,80,100]);
 assert.ok(hipOppositeFemurCoverage(ref,a,m,spanning)!.covered>0);
 for(const [s,g,surface] of [[ref,a,opposite],[offCentre,offCentreG,opposite],[ref,a,spanning]] as const){
  const raster=hipOppositeFemurCoverage(s,g,m,surface)!;
  const source=new Vector3(...g.source),crossing=new Vector3();
  const triangles=[];
  for(let i=0;i<surface.length;i+=9)triangles.push([0,3,6].map(k=>new Vector3(...hipPatientPoint([surface[i+k],surface[i+k+1],surface[i+k+2]],s,m))));
  for(let y=4;y<240;y+=11)for(let x=3;x<300;x+=13){
   const panel=g.centre.map((v,i)=>v+g.horizontal[i]*(x+.5-150)+(i===1?119.5-y:0)) as V;
   const delta=new Vector3(...panel).sub(source),length=delta.length();
   const testRay=new Ray(source,delta.normalize());
   const found=triangles.some(([a,b,c])=>{const hit=testRay.intersectTriangle(a,b,c,false,crossing);return !!hit&&hit.distanceTo(source)<=length;});
   assert.equal(raster.mask[y*300+x],Number(found),side+' opposite femur ray at '+x+','+y);
  }
 }
 console.log(side,'aligned opposite femur detector cells',exact.covered,'of',exact.total,'; central-ray miss still covers 17104');

 console.log(side,'aligned ray crosses opposite femur before hip at',alignedPath.oppositeFemur.map(v=>v.toFixed(2)).join(', '),'; raised deck and off-panel cases verified');
}

// Isolate shading from the display-grid change: the control has one constant
// matte normal per triangle but otherwise uses the same 300 × 240 optical grid.
const layer=mesh.registration!.materials!.indexOf('envelope');
const skinPositions=mesh.positions.subarray(mesh.layers.findIndex(l=>l===layer)*9);
const skin={positions:skinPositions,colours:new Float32Array(skinPositions.length).fill(.85),kind:'triangles' as const};
const skinBefore=skinPositions.slice();
const normals=roomSurfaceNormals(skinPositions);
const buffers={positions:new Float32Array(skinPositions.length),normals:new Float32Array(skinPositions.length)};
const frame={...hipOpticalFrame,detectorWidthMm:DETECTOR.width,detectorHeightMm:DETECTOR.height};
function edgeGrain(image:ReturnType<typeof renderRoomSurface>){
 const {width,height,data}=image,values:number[]=[];
 for(let y=2;y<height-2;y++)for(let x=2;x<width-2;x++){
  const i=y*width+x;
  for(const step of [1,width]){
   if(![-2,-1,0,1,2].every(k=>data[4*(i+k*step)+3]===255))continue;
   values.push(Math.abs(2*data[4*i]-data[4*(i-step)]-data[4*(i+step)]));
  }
 }
 values.sort((a,b)=>a-b);
 return values[Math.floor(values.length*.95)];
}
let flatGrain=0,smoothGrain=0;
for(const side of ['Left','Right'] as const){
 const m=hipLandmarks(mesh,side),ref=referenceHipSetup(side,m);
 for(const setup of [ref,{...ref,x:18,z:-22,yaw:15,receiverYaw:ref.receiverYaw+12,receiverY:ref.receiverY+37}]){
  const g=setupGeometry(setup,side,m);
  const posed=hipDetectorSurface(skin,setup,m,g,buffers);
  assert.equal(posed.positions,buffers.positions);assert.equal(posed.normals,buffers.normals);
  const flatNormals=new Float32Array(posed.positions.length),expected=new Float32Array(posed.positions.length);
  for(let i=0;i<posed.positions.length;i+=9){
   const ps=[0,3,6].map(k=>{
    const j=i+k;
    const native:V=[skinPositions[j],skinPositions[j+1],skinPositions[j+2]];
    const project=(p:V)=>detectorLocal(hipPatientPoint(p,setup,m),g);
    const pos=project(native);
    expected.set(pos,j);
    const shifted=project(native.map((v,k)=>v+normals[j+k]) as V);
    for(let k=0;k<3;k++)assert.ok(Math.abs(shifted[k]-pos[k]-posed.normals[j+k])<1e-6);
    return new Vector3(expected[j],expected[j+1],expected[j+2]);
   });
   const n=ps[1].sub(ps[0]).cross(ps[2].sub(ps[0])).normalize().toArray();
   for(const k of [0,3,6])flatNormals.set(n,i+k);
  }
  assert.deepEqual(posed.positions,expected);
  const project=(p:V)=>projectHipDetector(p,g);
  const flat=renderRoomSurface({...skin,positions:expected},frame,1,0,true,project,flatNormals);
  const smooth=renderHipDetector(skin,setup,m,g,buffers);
  assert.deepEqual([smooth.width,smooth.height],[300,240]);
  assert.equal(smooth.visible,flat.visible);
  assert.deepEqual(smooth.depth,flat.depth,'Optical shading must not change the patient footprint or depth');
  const f=edgeGrain(flat),s=edgeGrain(smooth);
  console.log(side,'trolley yaw',setup.yaw,'skin edge grain p95',f,'→',s);
  assert.ok(s<f,'Optical skin must show less high-frequency faceting in each tested view');
  flatGrain+=f;smoothGrain+=s;
 }
}
assert.ok(smoothGrain<=.75*flatGrain,'Optical skin should reduce average test-view roughness by at least 25%');
assert.deepEqual(skinPositions,skinBefore,'Source skin geometry must not change');
