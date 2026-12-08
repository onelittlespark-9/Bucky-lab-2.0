import {readdir,readFile,stat,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
// Only the packed regional mesh is needed by the deployed app. Preserve upstream attribution.
for(const f of ['bones.glb','muscles.glb','ligaments.glb'])await rm('dist/anatomy/radregistry-source/'+f,{force:true});
const pack=await readFile('dist/anatomy/regional/elbow-left.bin');
if(pack.readUInt32LE(0)!==0x314c4542||pack.length!==32+pack.readUInt32LE(4)*40)throw Error('Missing or corrupt deployed elbow anatomy');
// Source CT data remains in the repository for offline development; it is not a production asset.
await rm('dist/cases',{recursive:true,force:true});
if(await stat('dist/cases').then(()=>true,()=>false))throw Error('Archived CT volumes remain in production bundle');
let revision=process.env.CF_PAGES_COMMIT_SHA||process.env.WORKERS_CI_COMMIT_SHA||process.env.GITHUB_SHA;
if(!revision){try{revision=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()}catch{revision='local-build'}}
await writeFile('dist/release.json',JSON.stringify({revision,anatomy:'registered-regional-mesh',ctSimulator:false,elbowBytes:pack.length,builtAt:new Date().toISOString()}));
for(const name of ['forearm','wrist','hand','knee','tibia-fibula','ankle','foot','facial-bones','shoulder','humerus','hip','femur','pelvis','cervical-spine','thoracic-spine','lumbar-spine','chest','abdomen']){const b=await readFile('dist/anatomy/regional/'+name+'.bin');if(b.readUInt32LE(0)!==0x32474d52||b.length!==16+b.readUInt32LE(4)*40)throw Error('Missing regional mesh '+name);}
// Production may only be published by a build that has staged both qualified chest sources.
// GitHub Actions already runs the acquisition/qualification pipeline before npm build.
for(const reviewDir of ['dist/anatomy/registered-chest','dist/anatomy/radregistry-chest']){
 if(!await stat(reviewDir).then(()=>true,()=>false))throw Error('Required chest anatomy absent: '+reviewDir+'. Deploy using the complete GitHub Actions anatomy preparation workflow.');
 const meta=JSON.parse(await readFile(reviewDir+'/chest.json','utf8')),packed=await readFile(reviewDir+'/chest.meshpack.bin'),raw=gunzipSync(packed);
 const sha=b=>createHash('sha256').update(b).digest('hex');
 if(sha(packed)!==meta.transportSha256||packed.length!==meta.transportBytes||sha(raw)!==meta.binarySha256||raw.readUInt32LE(0)!==0x32474d52||raw.length!==16+raw.readUInt32LE(4)*40)throw Error('Invalid hosted review geometry in deployment bundle');
 const expectedKind=reviewDir.endsWith('radregistry-chest')?'radregistry-credited-candidate':'registered-ct-candidate';
 if(meta.sourceKind!==expectedKind)throw Error('Unexpected hosted chest source '+reviewDir);
 const validation=JSON.parse(await readFile(reviewDir+'/validation.json','utf8'));
 if(!['PA erect','AP','Lateral erect'].every(p=>validation.some(v=>v.projection===p&&v.collimation==='passed'&&v.translation==='passed'&&v.visibleRoomPixels>100)))throw Error('Missing chest qualification evidence '+reviewDir);
 if(reviewDir.endsWith('radregistry-chest')){if(meta.sourceKind!=='radregistry-credited-candidate')throw Error('Wrong anatomy source in deployment bundle');for(const name of ['SOURCE.txt','sources.json','credits.json','LICENSE','LICENSE-slicer.txt'])await stat(reviewDir+'/'+name);}
 console.log('Verified hosted registered chest asset and transport hashes',reviewDir);
}
let count=0;async function scan(dir){for(const e of await readdir(dir,{withFileTypes:true})){const p=join(dir,e.name);if(e.isDirectory())await scan(p);else{const s=await stat(p);if(s.size>25*1024*1024)throw Error('Workers static asset exceeds 25 MiB: '+p+' ('+s.size+' bytes)');count++;}}}
await scan('dist');console.log('Validated deployment bundle: '+count+' files; release '+revision);

for(const slug of ['abdomen','pelvis','lumbar-spine','thoracic-spine','cervical-spine']){
 const root='dist/anatomy/registered-'+slug,meta=JSON.parse(await readFile(root+'/source.json','utf8')),density=await readFile(root+'/density.bin');
 if(meta.region!==slug||density.length!==meta.dimensions.reduce((a,b)=>a*b,1)*2||createHash('sha256').update(density).digest('hex')!==meta.sha256)throw Error('Invalid deployed registered density '+slug);
}

const contextRoot='dist/anatomy/registered-room-context-v2';
await rm('dist/anatomy/registered-room-context',{recursive:true,force:true});
const context=JSON.parse(await readFile(contextRoot+'/source.json','utf8')),shell=await readFile(contextRoot+'/exterior.i16');
if(context.version!==2||context.frame!=='minus-source-x_plus-source-z_plus-source-y'||context.sourceCase!=='s1397'||context.scaleMm!==.1||context.licence!=='CC BY 4.0'||!Number.isInteger(context.triangles)||context.triangles<2000||context.triangles>200000||shell.length!==18*context.triangles||createHash('sha256').update(shell).digest('hex')!==context.meshSha256)throw Error('Invalid optical-only room exterior pack');
const sourceVolume=gunzipSync(await readFile('public/cases/totalseg-s1397/volume.i16.gz'));
if(createHash('sha256').update(sourceVolume).digest('hex')!==context.sourceSha256)throw Error('Room exterior does not match its archived source');
for(const slug of ['abdomen','pelvis','lumbar-spine','thoracic-spine','cervical-spine']){
 const density=JSON.parse(await readFile('dist/anatomy/registered-'+slug+'/source.json','utf8')),region=context.regions[slug];
 const centre=[density.centre[0],density.centre[1],density.centre[2]+density.sourceBounds.z0];
 if(!region||region.densitySha256!==density.sha256||context.spacingMm.some((v,i)=>v!==density.spacingMm[i])||centre.some((v,i)=>v!==region.centre[i]))throw Error('Optical exterior and density registration mismatch '+slug);
}
console.log('Verified continuous optical room exterior against all five regional density packs');
