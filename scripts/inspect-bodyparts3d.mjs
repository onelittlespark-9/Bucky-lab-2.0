import {createHash} from 'node:crypto';
const revision='1c38bf35c254a891200d3cedecfd57abebe83d8d';
const root='https://raw.githubusercontent.com/ashemag/human-atlas/'+revision+'/public/';
const get=async path=>{const r=await fetch(root+path,{signal:AbortSignal.timeout(60000)});if(!r.ok)throw Error(path+' '+r.status);return Buffer.from(await r.arrayBuffer())};
const raw=await get('models/atlas.json');
const hash=createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex');
if(hash!=='0f81b5621479a0c0548f4683c316f33bd4d6545b')throw Error('Pinned BodyParts3D manifest integrity mismatch');
const atlas=JSON.parse(raw);
if(atlas.version!=='BodyParts3D 4.0'||atlas.parts.length!==2234)throw Error('Unexpected atlas source version');
const concepts=atlas.concepts.filter(p=>/^(skin|skin of body|entire skin|right lung|left lung|lung|heart|liver|spleen|stomach|kidney|right kidney|left kidney|diaphragm|small intestine|large intestine|colon|pancreas|urinary bladder|trachea|esophagus|aorta|rib|sternum|thoracic vertebra|clavicle|scapula|humerus)$/i.test(p.name));
console.log('ATLAS_CONCEPTS '+JSON.stringify(concepts));
console.log('ATLAS_SYSTEMS '+JSON.stringify([...new Set(atlas.parts.map(p=>p.system))]));
console.log('ATLAS_CANDIDATES '+JSON.stringify(atlas.parts.filter(p=>/^(skin|skin of body|entire skin|right lung|left lung|lung|heart|liver|spleen|stomach|kidney|right kidney|left kidney|diaphragm|small intestine|large intestine|colon|pancreas|urinary bladder|trachea|esophagus|aorta)$/i.test(p.name)).map(p=>({id:p.id,name:p.name,system:p.system,bounds:p.bounds,chunk:p.chunk,indexCount:p.indexCount}))));
console.log('ATLAS_SKIN '+JSON.stringify(atlas.parts.filter(p=>/skin|integument/i.test(p.system)||/^(skin|skin of body|entire skin)$/i.test(p.name)).map(p=>({id:p.id,name:p.name,system:p.system,bounds:p.bounds})).slice(0,40)));
console.log('ATLAS_CHUNKS '+JSON.stringify(atlas.chunks));

for(const name of ['right lung','left lung','heart','liver','small intestine','large intestine']){
 const c=atlas.concepts.find(c=>c.name===name),ids=new Set(c?.elements??[]);
 const selected=atlas.parts.filter(p=>ids.has(p.id)&&['respiratory','cardiac','digestive'].includes(p.system));
 console.log('ATLAS_ORGAN '+name+' '+JSON.stringify(selected.map(p=>[p.id,p.name,p.system,p.bounds,p.indexCount])));
}
console.log('ATLAS_AXIAL '+JSON.stringify(atlas.parts.filter(p=>p.system==='skeletal'&&p.bounds[0][1]<1.48&&p.bounds[1][1]>.82&&Math.min(Math.abs(p.bounds[0][0]),Math.abs(p.bounds[1][0]))<.20).map(p=>[p.id,p.name,p.bounds])));

console.log('ATLAS_PARENCHYMA '+JSON.stringify(atlas.parts.filter(p=>/lung|pulmonary|myocardium|ventricle|liver|hepatic|pericardium/i.test(p.name)&&!/artery|vein|tributary|branch|bronch|valve|cusp|duct|nerve|lymph|ligament|segmental tree/i.test(p.name)).map(p=>[p.id,p.name,p.system,p.bounds,p.indexCount])));
