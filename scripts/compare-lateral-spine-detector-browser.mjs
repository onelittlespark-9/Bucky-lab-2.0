import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {closeCollimationForComparison,openCollimation} from './browser-collimation.mjs';
const prior=process.env.LATERAL_DETECTOR_BASELINE;
assert.ok(prior,'Set LATERAL_DETECTOR_BASELINE to the exact parent production build');
const sites=[[4181,prior],[4199,process.env.LATERAL_DETECTOR_DIST??'dist']];
const out=process.env.LATERAL_DETECTOR_EVIDENCE??'/tmp/lateral-spine-detector-browser';
const servers=sites.map(([port,dir])=>spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',String(port),'--strictPort','--bypass-lock','--outDir',dir],{stdio:'inherit'}));
const views=[['Lumbar spine','Lateral'],['Thoracic spine','Lateral'],['Lumbar spine','AP'],['Thoracic spine','AP'],['Cervical spine','Lateral erect']];
let browser;
try{
 await mkdir(out,{recursive:true});
 for(const [port] of sites){
  let ready=false;
  for(let i=0;i<100&&!ready;i++){try{ready=(await fetch('http://127.0.0.1:'+port)).ok}catch{}if(!ready)await new Promise(r=>setTimeout(r,250));}
  assert.ok(ready,'Preview not reachable '+port);
 }
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-webgl','--disable-gpu','--no-sandbox']});
 for(const width of [390,1280])for(const [region,projection] of views){
  const results=[],changed=projection==='Lateral';
  for(const [port] of sites){
   const page=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:1,hasTouch:width===390,isMobile:width===390,reducedMotion:'reduce'});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto('http://127.0.0.1:'+port);
   await page.getByRole('button',{name:'Radiography',exact:true}).click();
   const exams=page.locator('.exam-selection');
   await exams.locator('.area-card').filter({has:page.getByText(region,{exact:true})}).click();
   await exams.locator('.area-card').filter({has:page.getByText(projection,{exact:true})}).click();
   const workspace=page.getByTestId('regional-workspace');
   await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>100);
   assert.equal(await workspace.getAttribute('data-room-context'),'same-source-exterior');
   assert.equal(await workspace.getAttribute('data-anatomy-source'),'registered-regional-density');
   await closeCollimationForComparison(page);
   const canvas=loc=>loc.evaluate(c=>c.toDataURL()),room=page.getByTestId('room-3d-canvas');
   const path=`${out}/${width}-${region.toLowerCase().split(' ')[0]}-${port}`;
   const roomInitial=await canvas(room);
   if(changed)await room.screenshot({path:path+'-room.png'});
   await page.getByRole('button',{name:'Tube’s-eye only',exact:true}).click();
   const eye=page.getByTestId('tube-eye-viewport').locator('canvas');
   const wait=state=>page.waitForFunction(state=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState===state,state);
   await wait('positioning');
   const eyeInitial=await canvas(eye);
   await openCollimation(page,240,360);
   await page.getByTestId('sim-expose').click();
   await wait('exposed');
   const image=await canvas(eye);
   if(changed)await eye.screenshot({path:path+'-xray.png'});
   assert.ok(await page.getByRole('button',{name:'Accept image',exact:true}).count(),'Existing preset review remains available');
   let moved=null;
   if(changed&&port===4199){
    await page.getByRole('button',{name:'Repeat / reposition',exact:true}).click();
    await wait('positioning');
    await page.getByRole('slider',{name:/Rotation/}).fill('-19');
    await page.getByRole('slider',{name:/Horizontal position/}).fill('32');
    await page.waitForFunction(old=>document.querySelector('[data-testid="tube-eye-viewport"] canvas').toDataURL()!==old,eyeInitial);
    await page.getByTestId('sim-expose').click();
    await wait('exposed');
    moved=await canvas(eye);
    assert.notEqual(image,moved,'Patient movement must change the exposure too');
    await page.getByRole('button',{name:'Start fresh manual attempt',exact:true}).click();
    await closeCollimationForComparison(page);
    await openCollimation(page,240,360);
    await page.getByTestId('sim-expose').click();
    await wait('exposed');
    await page.getByRole('button',{name:'Submit independent review',exact:true}).waitFor();
   }
   results.push({roomInitial,eyeInitial,image});
   assert.deepEqual(errors,[]);
   await page.close();
  }
  const [a,b]=results;
  for(const k of ['roomInitial','eyeInitial'])assert.equal(a[k],b[k],k+' must stay pixel-exact');
  if(changed)assert.notEqual(a.image,b.image,'Only the supported lateral exposure should change');
  else assert.equal(a.image,b.image,'Adjacent exposure must stay pixel-exact');
  console.log(width,region,projection,changed?'detector image changed; all positioning unchanged':'all canvases unchanged');
 }
}finally{await browser?.close();for(const server of servers)server.kill();}
