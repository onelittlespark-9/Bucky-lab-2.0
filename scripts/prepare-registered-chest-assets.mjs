import {readFile,mkdir,writeFile,copyFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
const rad=process.argv[2]==='radregistry';
const src=rad?'build/radregistry-source-review/chest-review':'build/registered-scan-chest',dst=rad?'public/anatomy/radregistry-chest':'public/anatomy/registered-chest';
const bytes=await readFile(src+'/chest.bin'),meta=JSON.parse(await readFile(src+'/chest.json','utf8'));
const validation=JSON.parse(await readFile(src+'/validation.json','utf8'));
if(bytes.length>40*1024*1024||createHash('sha256').update(bytes).digest('hex')!==meta.binarySha256||meta.sourceKind!==(rad?'radregistry-credited-candidate':'registered-ct-candidate')||meta.licence!==(rad?'CC BY-SA 4.0; BodyParts3D CC BY-SA 2.1 Japan':'CC BY 4.0'))throw Error('Invalid registered chest candidate');
if(!['PA erect','AP','Lateral erect'].every(p=>validation.some(v=>v.projection===p&&v.collimation==='passed'&&v.translation==='passed'&&v.visibleRoomPixels>100)))throw Error('Registered chest geometry checks missing');
const gz=gzipSync(bytes,{level:9});if(gz.length>25*1024*1024)throw Error('Compressed candidate exceeds hosting limit');
await mkdir(dst,{recursive:true});await writeFile(dst+'/chest.meshpack.bin',gz);await writeFile(dst+'/chest.json',JSON.stringify({...meta,transportEncoding:'gzip',transportBytes:gz.length,transportSha256:createHash('sha256').update(gz).digest('hex')}));await writeFile(dst+'/validation.json',JSON.stringify(validation));
if(rad){await copyFile(src+'/SOURCE.txt',dst+'/SOURCE.txt');await copyFile('scripts/radregistry-anatomy-sources.json',dst+'/sources.json');for(const name of ['credits.json','LICENSE','LICENSE-slicer.txt'])await copyFile('public/anatomy/radregistry-source/'+name,dst+'/'+name);}
console.log('Published experimental registered mesh candidate:',gz.length,'compressed bytes; clinical review pending');
