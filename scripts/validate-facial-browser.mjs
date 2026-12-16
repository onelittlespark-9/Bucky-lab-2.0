import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
import {expectStarterCollimation,openCollimation} from './browser-collimation.mjs';

const reference=process.env.FACE_BASELINE_DIST;
const detectorOnly=process.env.FACE_DETECTOR_ONLY==='1';
const guidanceOnly=process.env.FACE_GUIDANCE_ONLY==='1';
assert.ok(reference,'Set FACE_BASELINE_DIST to a built comparison revision');
const output=process.env.FACE_BROWSER_OUTPUT??'/tmp/face-browser';
const outDirs=[reference,process.env.FACE_CANDIDATE_DIST??'dist'];
const url=['http://127.0.0.1:4191','http://127.0.0.1:4192'];
const servers=url.map((u,i)=>spawn(process.execPath,['node_modules/vite/bin/vite.js','preview', '--host','127.0.0.1','--port',new URL(u).port,'--strictPort','--bypass-lock','--outDir',outDirs[i]],{stdio:'inherit'}));
const targets=[['Facial bones','Occipito-mental','OM'],['Facial bones','Occipito-mental 30°','OM30'],['Cervical spine','AP','cervical'],['Shoulder','AP','shoulder']];
let browser;
try{
 await mkdir(output,{recursive:true});
 for(const u of url){
  let ready=false;
  for(let i=0;i<80&&!ready;i++){
   try{ready=(await fetch(u)).ok;}catch{}
   if(!ready)await new Promise(r=>setTimeout(r,250));
  }
  assert.ok(ready,'Comparison server failed '+u);
 }
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-webgl','--disable-gpu']});
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:850},hasTouch:width===390,isMobile:width===390,deviceScaleFactor:1});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  for(const [region,view,id] of targets){
   const results=[];
   for(let i=0;i<2;i++){
    await page.goto(url[i]);
    await page.getByRole('button',{name:'Radiography',exact:true}).click();
    const exams=page.locator('.exam-selection');
    await exams.locator('.area-card').filter({has:page.getByText(region,{exact:true})}).click();
    await exams.locator('.area-card').filter({has:page.getByText(view,{exact:true})}).click();
    const room=page.getByTestId('room-3d-canvas');
    const snap=canvas=>canvas.evaluate(c=>c.toDataURL());
    await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>0,null,{timeout:60000});
    const beforeRoom=await snap(room);
    const save=(k,frame)=>writeFile(output+'/'+width+'-'+id+'-'+k+'-'+i+'.png',Buffer.from(frame.split(',')[1],'base64'));
    await save('room',beforeRoom);
    await page.getByRole('button',{name:'Tube’s-eye only',exact:true}).click();
    const eye=page.getByTestId('tube-eye-viewport').locator('canvas');
    const wait=state=>page.waitForFunction(s=>{const c=document.querySelector('[data-testid="tube-eye-viewport"] canvas');return c?.dataset.renderState===s},state,{timeout:60000});
    await wait('positioning');
    await expectStarterCollimation(page);
    const beforeEye=await snap(eye);
    await save('eye',beforeEye);
    await openCollimation(page);
    await page.getByTestId('sim-expose').click();
    await wait('exposed');
    const radiograph=await snap(eye);
    await save('xray',radiograph);
    assert.ok(Number(await eye.getAttribute('data-attenuating-pixels'))>1000);
    if(i===1&&region==='Facial bones'){
     // The actual slider repositions the same head, and requires a new exposure.
     const extension=page.getByRole('slider',{name:'Head extension'});
     await extension.fill('25');
     await wait('positioning');
     assert.notEqual(await snap(eye),beforeEye);
     await page.getByTestId('sim-expose').click();
     await wait('exposed');
     assert.notEqual(await snap(eye),radiograph);
    }
    results.push([beforeRoom,beforeEye,radiograph]);
   }
   if(region==='Facial bones'&&!guidanceOnly){
    assert.notEqual(results[0][2],results[1][2],id+' exposure must change');
    if(detectorOnly)assert.deepEqual(results[0].slice(0,2),results[1].slice(0,2),id+' physical views changed');
    else for(let i=0;i<2;i++)assert.notEqual(results[0][i],results[1][i]);
   }else assert.deepEqual(results[0],results[1],id+' control changed');
   assert.deepEqual(errors,[]);
   console.log('PASS',width,id);
  }
  await page.close();
 }
}finally{await browser?.close();servers.forEach(s=>s.kill());}
