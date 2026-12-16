import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {closeCollimationForComparison,openCollimation} from './browser-collimation.mjs';

const before=process.env.CHEST_SCATTER_BASELINE;
assert.ok(before,'CHEST_SCATTER_BASELINE must be the exact prior production build');
const sites=[[4181,before],[4199,process.env.CHEST_SCATTER_DIST??'dist']];
const out=process.env.CHEST_SCATTER_EVIDENCE??'/tmp/chest-scatter-browser';
const servers=sites.map(([port,dir])=>spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',String(port),'--strictPort','--bypass-lock','--outDir',dir],{stdio:'inherit'}));
let browser;
try{
 await mkdir(out,{recursive:true});
 for(const [port] of sites){
  let ready=false;
  for(let i=0;i<100&&!ready;i++){try{ready=(await fetch('http://127.0.0.1:'+port)).ok}catch{}if(!ready)await new Promise(r=>setTimeout(r,250));}
  assert.ok(ready,'Preview not reachable '+port);
 }
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-webgl','--disable-gpu','--no-sandbox']});
 for(const width of [390,1280])for(const [region,name,id] of [['Chest','PA erect','pa'],['Chest','AP','ap'],['Chest','Lateral erect','lat'],['Shoulder','AP','shoulder']]){
  const output=[];
  for(const [port] of sites){
   const page=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:1,hasTouch:width===390,isMobile:width===390,reducedMotion:'reduce'});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto('http://127.0.0.1:'+port);
   await page.getByRole('button',{name:'Radiography',exact:true}).click();
   const exams=page.locator('.exam-selection');
   await exams.locator('.area-card').filter({has:page.getByText(region,{exact:true})}).click();
   await exams.locator('.area-card').filter({has:page.getByText(name,{exact:true})}).click();
   const room=page.getByTestId('room-3d-canvas');
   await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>100);
   await closeCollimationForComparison(page);
   const roomCode=await room.evaluate(c=>c.toDataURL());
   await page.getByRole('button',{name:'Tube’s-eye only',exact:true}).click();
   const eye=page.getByTestId('tube-eye-viewport').locator('canvas');
   const wait=state=>page.waitForFunction(state=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState===state,state);
   await wait('positioning');
   const optical=await eye.evaluate(c=>c.toDataURL());
   await openCollimation(page);
   await page.getByTestId('sim-expose').click();
   await wait('exposed');
   const xray=await eye.evaluate(c=>c.toDataURL());
   const orientation=await eye.getAttribute('data-display-orientation');
   const flip=await eye.getAttribute('data-display-flip');
   if(id==='ap'||id==='pa'){
    assert.equal(orientation,'clinical-frontal');
    assert.equal(flip,id==='pa'?'true':'false');
    await writeFile(`${out}/${width}-${id}-${port}.png`,Buffer.from(xray.split(',')[1],'base64'));
    const contrast=page.getByRole('slider',{name:'Chest contrast',exact:true});
    await contrast.fill('1.2');
    await page.waitForFunction(base=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.toDataURL()!==base,xray);
    await page.getByRole('button',{name:'Reset chest processing',exact:true}).click();
    await page.waitForFunction(base=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.toDataURL()===base,xray);
   }
   output.push({roomCode,optical,xray});
   assert.deepEqual(errors,[]);
   await page.close();
  }
  assert.equal(output[0].optical,output[1].optical);
  assert.equal(output[0].roomCode,output[1].roomCode);
  if(id==='ap'||id==='pa')assert.notEqual(output[0].xray,output[1].xray);else assert.equal(output[0].xray,output[1].xray);
  console.log(width,id,'room and tube eye exact',id==='ap'||id==='pa'?'frontal exposure improved':'unrelated exposure exact');
 }
}finally{await browser?.close();for(const s of servers)s.kill();}
