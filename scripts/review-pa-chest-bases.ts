// Offline comparison only. This never changes any acquisition anatomy or field preset.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {loadRegisteredChestCandidate,poseRegionalMesh} from '../src/core/regional-mesh';
import {projectElbow,type ElbowSettings} from '../src/core/mesh-elbow';
import {orientRadiograph,chestDisplayOrientation} from '../src/core/radiograph-orientation';
import {regionalScatterModel} from '../src/core/detector-physics';

const dir='public/anatomy/radregistry-chest',w=350,h=430;
const [compressed,meta]=await Promise.all([readFile(dir+'/chest.meshpack.bin'),readFile(dir+'/chest.json','utf8')]);
const mesh=await loadRegisteredChestCandidate(new File([new Uint8Array(gunzipSync(compressed))],'chest.bin'),new File([meta],'chest.json'));
const pose=poseRegionalMesh(mesh,'Chest','PA erect',0,0,0);
const flip=chestDisplayOrientation(pose,'PA erect')!.flip;
const full={x:0,y:0,width:w,height:h},tight={x:17.5,y:27.5,width:315,height:315};
const settings:ElbowSettings={view:'AP',rotation:0,flexion:0,patientX:0,patientY:0,kVp:125,mAs:2,sidCm:180,field:full,detector:{grid:true,seed:1,quantumNoise:false,scatterStrength:.08,scatterModel:regionalScatterModel('Chest','PA erect',mesh.registration!.sourceKind)}};
const render=(field:typeof full)=>projectElbow({triangles:[],medial:[0,0,0],lateral:[1,0,0]},{...settings,field},pose,{width:w,height:h});
const [a,b]=[render(full),render(tight)];
let count=0,maxDelta=0;
for(let i=0;i<a.fieldMask.length;i++)if(b.fieldMask[i]){
 assert.equal(a.fieldMask[i],1);count++;
 maxDelta=Math.max(maxDelta,Math.abs(a.lineIntegral[i]-b.lineIntegral[i]));
}
assert.ok(count>96000);
assert.equal(maxDelta,0);
function landmarks(name:string){
 const layer=pose.chestLayerNames!.indexOf(name);assert.ok(layer>=0);
 const hi=new Float64Array(w).fill(-Infinity);
 let top=Infinity;
 const point=(i:number)=>{
  const [x,y,z]=pose.positions.subarray(i,i+3),m=1800/(1800-z),u=w/2+x*m;
  return [flip?w-u:u,h/2-y*m];
 };
 for(let i=0;i<pose.layers.length;i++)if(pose.layers[i]===layer){
  const p=[point(i*9),point(i*9+3),point(i*9+6)];
  top=Math.min(top,...p.map(v=>v[1]));
  for(const [a,b] of [[p[0],p[1]],[p[1],p[2]],[p[2],p[0]]]){
   if(a[0]===b[0])continue;
   for(let x=Math.max(0,Math.ceil(Math.min(a[0],b[0])-.5));x<Math.min(w,Math.floor(Math.max(a[0],b[0])-.5)+1);x++){
    const y=a[1]+(b[1]-a[1])*((x+.5-a[0])/(b[0]-a[0]));
    hi[x]=Math.max(hi[x],y);
   }
  }
 }
 let baseX=0;
 for(let x=1;x<w;x++)if(hi[x]>hi[baseX])baseX=x;
 const baseY=hi[baseX],end=Math.floor(b.fieldMask.lastIndexOf(1)/w)+1;
 return {top,baseX:baseX+.5,baseY,belowFull:h-baseY,belowTight:end-baseY};
}
const lungs=['lung_r','lung_l'].map(landmarks);
assert.ok(lungs.every(l=>l.belowFull>90));
assert.ok(lungs.every(l=>l.belowTight>0&&l.belowTight<30));
console.log(JSON.stringify({sourceSHA256:createHash('sha256').update(compressed).digest('hex'),clinicalReferenceSHA256:createHash('sha256').update(await readFile('public/clinical-reference/chest-pa-normal.jpg')).digest('hex'),flip,count,maxDelta,lungs},null,2));
if(process.argv[2])for(const [label,r] of [['full',a],['tight',b]] as const){
 const px=orientRadiograph(r.radiograph,w,h,flip);
 await writeFile(process.argv[2]+'-'+label+'.pgm',Buffer.concat([Buffer.from(`P5\n${w} ${h}\n255\n`),Buffer.from(px.filter((_,i)=>i%4===0))]));
}
