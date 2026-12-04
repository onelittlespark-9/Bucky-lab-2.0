/** Offline geometric checks for the modelled upright Bucky. No inferred ceiling or rail. */
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {decodeRegionalMesh,poseRegionalMesh,atlasTorsoDisplay} from '../src/core/regional-mesh.ts';
import {regionalDetectorCm} from '../src/core/detector-workspace.ts';
import {correctLateralReviewContact,REVIEW_DETECTOR_MARGIN_MM} from '../src/core/lateral-detector-contact.ts';
import {detectorHousing} from '../src/core/room-geometry.ts';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions.ts';

const root=process.argv[2]??'build/radregistry-source-review/browser-review';
const p=RADIOGRAPHIC_POSITIONS.find(p=>p.id==='chest-lateral-erect');
const [width,height]=regionalDetectorCm(p).map(cm=>cm*10);
const detector={detectorWidthMm:width,detectorHeightMm:height};
const housing=detectorHousing(detector);
const front=housing.centre[2]+housing.size[2]/2;

// Clip skin triangles to each finite detector footprint before finding
// signed separation. Checking triangle centroids alone would miss edge
// crossings. The upright panel has 10 mm of housing on each side.
function closestInFootprint(coords,halfW,halfH){
 let nearest=null;
 for(let i=0;i<coords.length;i+=9){
  const xs=[coords[i],coords[i+3],coords[i+6]],ys=[coords[i+1],coords[i+4],coords[i+7]];
  if(Math.min(...xs)>halfW||Math.max(...xs)<-halfW||Math.min(...ys)>halfH||Math.max(...ys)<-halfH)continue;
  let poly=xs.map((x,j)=>[x,ys[j],coords[i+3*j+2]]);
  for(const [axis,sign,b] of [[0,1,halfW],[0,-1,halfW],[1,1,halfH],[1,-1,halfH]]){
   const clipped=[];
   for(let j=0;j<poly.length;j++){
    const a=poly[j],c=poly[(j+1)%poly.length],da=b-sign*a[axis],dc=b-sign*c[axis];
    if(da>=0)clipped.push(a);
    if((da>=0)!==(dc>=0))clipped.push(a.map((t,k)=>t+(c[k]-t)*da/(da-dc)));
   }
   poly=clipped;
  }
  for(const point of poly)if(!nearest||point[2]<nearest[2])nearest=point;
 }
 return nearest;
}
assert.equal(closestInFootprint(Float32Array.of(-3,0,5,3,0,-1,-3,1,5),1,1)[2],1,'Check crossing triangles with all vertices outside the footprint');
assert.equal(closestInFootprint(Float32Array.of(-3,5,5,3,5,-1,-3,6,5),1,1),null);
const maximumY=b=>{let max=-Infinity;for(let i=1;i<b.length;i+=3)max=Math.max(max,b[i]);return max;};
const report={};
for(const label of ['rest','raised']){
 const registration=JSON.parse(await readFile(join(root,label+'-review.json'),'utf8'));
 const binary=await readFile(join(root,label+'-review.bin'));
 assert.equal(createHash('sha256').update(binary).digest('hex'),registration.binarySha256);
 const mesh={...decodeRegionalMesh(new Uint8Array(binary).buffer),registration};
 const posed=poseRegionalMesh(mesh,p.region,p.projection,0,0,0);
 const cropped=atlasTorsoDisplay(posed,registration,false,.32),expanded=atlasTorsoDisplay(posed,registration,false,.32,true);
 const skinId=registration.materials.indexOf('envelope');
 const skin=new Float32Array(posed.layers.reduce((n,id)=>n+Number(id===skinId),0)*9);
 let cursor=0,base=Infinity;
 for(let i=0;i<posed.layers.length;i++)if(posed.layers[i]===skinId){
  const off=i*9;skin.set(posed.positions.subarray(off,off+9),cursor);cursor+=9;
  base=Math.min(base,posed.positions[off+1],posed.positions[off+4],posed.positions[off+7]);
 }
 const croppedTop=maximumY(cropped.skin.positions),expandedTop=maximumY(expanded.skin.positions);
 assert.equal(expandedTop,maximumY(skin),'Expanded superior room context must retain the top of the actual shell');
 const point=closestInFootprint(skin,housing.size[0]/2,housing.size[1]/2);
 assert.notEqual(point,null,'Skin must meet the Bucky footprint');
 if(label==='raised')assert.ok(expandedTop>croppedTop+100);
 const separating=(pose)=>{
  // Independent oracle: clip a copied exterior triangle soup rather than
  // using the production nearest-point iteration or its fast branches.
  const coords=new Float32Array(skin.length);
  let j=0;
  for(let i=0;i<pose.layers.length;i++)if(pose.layers[i]===skinId){
   coords.set(pose.positions.subarray(i*9,i*9+9),j);j+=9;
  }
  const p=closestInFootprint(coords,housing.size[0]/2,housing.size[1]/2);
  return p===null?null:p[2]-front;
 };
 const corrected=correctLateralReviewContact(posed,detector);
 const correctedGap=separating(corrected.pose);
 assert.ok(Math.abs(correctedGap-REVIEW_DETECTOR_MARGIN_MM)<.0002);
 assert.ok(Math.abs(corrected.correctionMm+point[2]-front-REVIEW_DETECTOR_MARGIN_MM)<.0002);
 const variations=[];
 for(const rotation of [-15,0,15])for(const [x,y] of [[-50,-50],[0,0],[50,50]]){
  const start=poseRegionalMesh(mesh,p.region,p.projection,rotation,x,y);
  const fixed=correctLateralReviewContact(start,detector);
  const gap=separating(fixed.pose);
  assert.ok(gap!==null&&gap>=REVIEW_DETECTOR_MARGIN_MM-.0002);
  variations.push({rotation,x,y,gapMm:gap,correctionMm:fixed.correctionMm});
 }
 report[label]={correctedGapMm:correctedGap,correctionMm:corrected.correctionMm,variations,croppedTopMm:croppedTop,expandedTopMm:expandedTop,
  heightOfShellMm:expandedTop-base,frontBuckyGapMm:point[2]-front,nearestSkinPointMm:point};
}
report.scope='Static clearance from fitted skin to finite Bucky housing front face at preset and sampled translations/yaws; no ceiling, rail, motion, tube-head or contact claim.';
await writeFile(join(root,'room-clearance.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
