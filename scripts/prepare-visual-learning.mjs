import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const item=JSON.parse(await readFile('public/pathology/sources.json','utf8')).find(v=>v.id==='bullous-emphysema');
const file='public'+item.src,valid=b=>b.length===495253&&createHash('sha1').update(b).digest('hex')===item.sha1;
let bytes;try{bytes=await readFile(file);}catch{}
if(!bytes||!valid(bytes)){
 const response=await fetch(item.downloadUrl,{headers:{'User-Agent':'BuckyLab2/1.0 educational reference (https://github.com/onelittlespark-9/Bucky-lab-2.0)'},signal:AbortSignal.timeout(60000)});
 if(!response.ok)throw Error('Bullous emphysema source HTTP '+response.status);
 bytes=Buffer.from(await response.arrayBuffer());
 if(!valid(bytes))throw Error('Bullous emphysema image integrity mismatch');
 await mkdir('public/pathology',{recursive:true});await writeFile(file,bytes);
}
console.log('Verified licensed bullous emphysema clinical image');
