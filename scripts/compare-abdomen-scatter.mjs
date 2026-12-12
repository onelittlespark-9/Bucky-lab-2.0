import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {closeCollimationForComparison,openCollimation} from './browser-collimation.mjs';

const before=process.env.ABDOMEN_SCATTER_BASELINE;
assert.ok(before,'ABDOMEN_SCATTER_BASELINE must be the exact prior production build');
const sites=[[4181,before],[4199,process.env.ABDOMEN_SCATTER_DIST??'dist']];
const out=process.env.ABDOMEN_SCATTER_EVIDENCE??'/tmp/abdomen-scatter-browser';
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
 for(const width of [390,1280])for(const [region,name] of [['Abdomen','AP supine'],['Pelvis','AP'],['Lumbar spine','AP']]){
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
   const register=await page.evaluate(()=>performance.getEntriesByType('resource').some(x=>x.name.endsWith('/anatomy/registered-abdomen/density.bin')));
   if(region==='Abdomen')assert.ok(register,'Test must use the loaded registered abdomen density, not a fallback');
   await openCollimation(page,region==='Abdomen'?280:undefined,region==='Abdomen'?430:undefined);
   await page.getByTestId('sim-expose').click();
   await wait('exposed');
   const xray=await eye.evaluate(c=>c.toDataURL());
   output.push({roomCode,optical,xray});
   if(region==='Abdomen'){
    await eye.screenshot({path:`${out}/${width}-${port}.png`});
    await page.getByRole('button',{name:'Start fresh manual attempt',exact:true}).click();
    await closeCollimationForComparison(page);
    await openCollimation(page,220,360);
    await page.getByTestId('sim-expose').click();
    await wait('exposed');
    assert.equal(await page.getByTestId('abdomen-landmark-coverage').count(),0);
    await page.getByRole('textbox',{name:'Image evidence and rationale'}).fill('The field is too small for full anatomy coverage.');
    await page.getByRole('region',{name:'Independent PLATECAANN review'}).getByRole('combobox').selectOption('Repeat with correction');
    await page.getByRole('button',{name:'Submit independent review',exact:true}).click();
    assert.match(await page.getByTestId('abdomen-landmark-coverage').innerText(),/Bladder: partly outside the field/);
   }
   assert.deepEqual(errors,[]);
   await page.close();
  }
  assert.equal(output[0].roomCode,output[1].roomCode,region+' room must be pixel-exact');
  assert.equal(output[0].optical,output[1].optical,region+' positioning image must be pixel-exact');
  if(region==='Abdomen')assert.notEqual(output[0].xray,output[1].xray,'Matched registered AP abdomen render must change');
  else assert.equal(output[0].xray,output[1].xray,region+' exposure must be pixel-exact');
  console.log(width,region,'matched production comparison passed');
 }
}finally{await browser?.close();for(const s of servers)s.kill();}
