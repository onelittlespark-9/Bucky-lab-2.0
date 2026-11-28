import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const revision='ac52bab01f467660d90e9d846398cba278dae59f';
const root='public/anatomy/radregistry-source';
const files={
 'bones.glb':'13b0531c0cb0a0fe964a596e100c12d5c5949031',
 'muscles.glb':'add8a9ee7fdf07b5e0af563be7851d00abd01afb',
 'ligaments.glb':'4ed4b54757e1075274e849cbbdc55c6c8186bd62',
 'index.json':'0dd567ae92268daa59fb232b07467de93e9011d4',
 'credits.json':'f92f9a42be2d74ba68e619a5d59f7f0b6a58f854',
 'LICENSE':'05065fb6f71d46835d5de2692edbebf7e83d6f41',
 'LICENSE-slicer.txt':'eef693232a65a5b1582f7190f59e6da6b21d706c'
};
const gitHash=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
await mkdir(root,{recursive:true});
for(const [name,sha] of Object.entries(files)){
 let bytes;try{bytes=await readFile(root+'/'+name)}catch{}
 if(!bytes||gitHash(bytes)!==sha){
  const response=await fetch('https://raw.githubusercontent.com/lucgrn3/anatomy-models/'+revision+'/'+name,{signal:AbortSignal.timeout(60000)});
  if(!response.ok)throw Error('Anatomy asset '+name+': '+response.status);
  bytes=Buffer.from(await response.arrayBuffer());
  if(gitHash(bytes)!==sha)throw Error('Anatomy asset integrity failure: '+name);
  await writeFile(root+'/'+name,bytes);
 }
}
const index=JSON.parse(await readFile(root+'/index.json','utf8'));
for(const id of ['ta2-1180.l','ta2-1210.l','ta2-1230.l'])if(index.nodes[id]?.layer!=='bones')throw Error('Missing elbow anatomy '+id);
for(const id of ['1207','1209'])if(index.landmarks[id]?.bone!=='ta2-1180.l')throw Error('Missing humeral epicondyle '+id);
await writeFile(root+'/SOURCE.txt','Anatomy 3D models by Data Value Consulting, adapted from Z-Anatomy, BodyParts3D, NIH 3D and university scans. CC BY-SA 4.0; per-node attribution in credits.json and additional licence in LICENSE-slicer.txt. Source: https://github.com/lucgrn3/anatomy-models/tree/'+revision+'\n');
console.log('Verified and staged RadRegistry-credited anatomy source assets.');
