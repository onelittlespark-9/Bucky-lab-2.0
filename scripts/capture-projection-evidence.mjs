// Reproducible visual evidence, not an automated clinical realism pass.
// Usage after npm run build: node --import tsx scripts/capture-projection-evidence.mjs
// Optionally pass projection IDs to capture a subset. Set BUCKY_BASE_URL to
// compare an existing build; omit it to serve this checkout's dist.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions.ts';
import {expectStarterCollimation,openCollimation} from './browser-collimation.mjs';

const url=process.env.BUCKY_BASE_URL||'http://127.0.0.1:4177';
const output=process.env.BUCKY_EVIDENCE_DIR||'browser-artifacts/projection-evidence';
const selected=process.argv.slice(2);
const projections=RADIOGRAPHIC_POSITIONS.filter(p=>!selected.length||selected.includes(p.id));
assert.equal(projections.length,selected.length||RADIOGRAPHIC_POSITIONS.length,'Unknown or repeated projection ID');
const server=process.env.BUCKY_BASE_URL?null:spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4177','--strictPort'],{stdio:'inherit'});
await mkdir(output,{recursive:true});

async function save(canvas,name){
 const image=await canvas.evaluate(c=>({png:c.toDataURL(),width:c.width,height:c.height,renderer:c.dataset.renderer,anatomyPixels:Number(c.dataset.anatomyPixels||0),attenuatingPixels:Number(c.dataset.attenuatingPixels||0)}));
 const {png,...meta}=image,bytes=Buffer.from(png.split(',')[1],'base64');
 await writeFile(join(output,name+'.png'),bytes);
 return {file:name+'.png',...meta,sha256:createHash('sha256').update(bytes).digest('hex')};
}

let browser;
try{
 let response;
 for(let i=0;i<60;i++){
  try{response=await fetch(new URL('/release.json',url));if(response.ok)break}catch{}
  await new Promise(r=>setTimeout(r,250));
 }
 assert.ok(response?.ok,'A stamped production-style build is required (run npm run build first)');
 const {revision}=await response.json();
 assert.ok(revision,'Missing build revision');
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-webgl','--disable-gpu']});
 const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 const records=[];
 for(const p of projections){
  // Isolate each setup from any lingering exposure/history state.
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  const entry={id:p.id,region:p.region,projection:p.projection,qualification:'not-assessed'};
  records.push(entry);
  try{
   await page.goto(url);
   await page.getByRole('button',{name:'Radiography',exact:true}).click();
   const exams=page.locator('.exam-selection');
   await exams.locator('.area-card').filter({has:page.getByText(p.region,{exact:true})}).click();
   await exams.locator('.area-card').filter({has:page.getByText(p.projection,{exact:true})}).click();
   const room=page.getByTestId('regional-xray-room');
   await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>0,null,{timeout:60000});
   entry.room=await save(room.getByTestId('room-3d-canvas'),p.id+'-room');
   entry.source=(await page.getByTestId('regional-workspace').count())?await page.getByTestId('regional-workspace').getAttribute('data-anatomy-source'):'articulated-elbow';
   const limit=page.getByTestId('anatomy-limit');
   if(await limit.count()){
    entry.qualification='positioning-only';
    entry.limit=await limit.textContent();
   }
   await page.getByRole('button',{name:'Tube’s-eye only',exact:true}).click();
   const eye=page.getByTestId('tube-eye-viewport').locator('canvas');
   await page.waitForFunction(()=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState==='positioning');
   await expectStarterCollimation(page);
   entry.positioning=await save(eye,p.id+'-positioning');
   const dock=page.getByTestId('exposure-dock');
   entry.technique=(await dock.locator('.exposure-dock-info').innerText()).split('\n').slice(0,3).join(' · ');
   // An open full field is a reproducible baseline, not recommended clinical collimation.
   await openCollimation(page);
   entry.detectorFieldMm={width:Number(await page.getByLabel('Collimation width (mm)',{exact:true}).inputValue()),height:Number(await page.getByLabel('Collimation height (mm)',{exact:true}).inputValue())};
   await page.getByTestId('sim-expose').click();
   await page.waitForFunction(()=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState==='exposed',null,{timeout:60000});
   entry.radiograph=await save(eye,p.id+'-radiograph');
   assert.ok(entry.radiograph.attenuatingPixels>0,'Blank exposure');
   assert.deepEqual(errors,[]);
   console.log('Captured',p.id,entry.source,entry.qualification);
  }catch(e){entry.error=String(e);console.error('Evidence capture failed:',p.id,entry.error);}
  finally{await page.close();}
  await writeFile(join(output,'manifest.json'),JSON.stringify({revision,mode:'default preset; full receptor width and height for repeatable comparison',records},null,2)+'\n');
 }
 assert.deepEqual(records.filter(r=>r.error).map(r=>r.id),[],'Some projections could not be captured');
}finally{await browser?.close();server?.kill();}
