import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {expectStarterCollimation,openCollimation} from './browser-collimation.mjs';

const before=process.env.CHEST_EXTERIOR_BASELINE;
assert.ok(before,'CHEST_EXTERIOR_BASELINE must be the exact prior production build');
const runs=[[4181,before],[4199,process.env.CHEST_EXTERIOR_DIST??'dist']];
const out=process.env.CHEST_EXTERIOR_EVIDENCE??'/tmp/chest-exterior-browser';
const servers=runs.map(([port,dir])=>spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',String(port),'--strictPort','--bypass-lock','--outDir',dir],{stdio:'inherit'}));
let browser;
try{
 await mkdir(out,{recursive:true});
 for(const [port] of runs){
  let ready=false;
  for(let i=0;i<100&&!ready;i++){try{ready=(await fetch('http://127.0.0.1:'+port)).ok}catch{}if(!ready)await new Promise(r=>setTimeout(r,250));}
  assert.ok(ready,'Preview not reachable '+port);
 }
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-webgl','--disable-gpu','--no-sandbox']});
 for(const width of [390,1280])for(const [name,id] of [['PA erect','pa'],['AP','ap'],['Lateral erect','lat']]){
  const output=[];
  for(const [port] of runs){
   const page=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:1,hasTouch:width===390,isMobile:width===390,reducedMotion:'reduce'});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto('http://127.0.0.1:'+port);
   await page.getByRole('button',{name:'Radiography',exact:true}).click();
   const exams=page.locator('.exam-selection');
   await exams.locator('.area-card').filter({has:page.getByText('Chest',{exact:true})}).click();
   await exams.locator('.area-card').filter({has:page.getByText(name,{exact:true})}).click();
   const room=page.getByTestId('room-3d-canvas'),workspace=page.getByTestId('regional-workspace');
   await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>100);
   await expectStarterCollimation(page);
   assert.equal(await workspace.getAttribute('data-anatomy-source'),id==='lat'?'atlas':'radregistry-credited-candidate');
   // This comparison predates the translucent default and qualifies the explicit opaque mode.
   const opaque=page.getByRole('button',{name:'Show patient surface',exact:true});
   if(port===4199&&await opaque.count()){
    const previous=await room.evaluate(c=>c.toDataURL());
    await opaque.click();
    await page.waitForFunction(old=>document.querySelector('[data-testid=room-3d-canvas]').toDataURL()!==old,previous);
   }
   const full=page.getByRole('button',{name:'Full patient surface',exact:true});
   const roomCode=await room.evaluate(c=>c.toDataURL());
   await room.screenshot({path:`${out}/${width}-${id}-${port}.png`});
   if(port===4199&&id!=='lat'){
    assert.equal(await workspace.getAttribute('data-chest-exterior'),'closed-source');
    assert.equal(await full.getAttribute('aria-pressed'),'false');
    await full.click();
    await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.fittedAnatomyBottomMm)<-1300);
    assert.ok(Number(await room.getAttribute('data-fitted-anatomy-top-mm'))>440);
    assert.ok(Number(await room.getAttribute('data-fitted-frame-padding-px'))>0);
    assert.equal(await full.getAttribute('aria-pressed'),'true');
    await room.screenshot({path:`${out}/${width}-${id}-full.png`});
    const vertical=page.getByRole('slider',{name:/Vertical position/});
    const base=Number(await room.getAttribute('data-fitted-anatomy-bottom-mm'));
    await vertical.fill('35');
    await page.waitForFunction(base=>Math.abs(Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.fittedAnatomyBottomMm)-base-35)<.1,base);
    await vertical.fill('0');
    await page.getByRole('button',{name:'Focus anatomy',exact:true}).click();
    await page.waitForFunction(()=>!document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.fittedAnatomyBottomMm);
    await page.getByRole('button',{name:'Show internal anatomy',exact:true}).click();
    assert.equal(await full.count(),0);
    await page.getByRole('button',{name:'Show patient surface',exact:true}).click();
    assert.equal(await full.count(),1);
   }else assert.equal(await full.count(),0);
   await page.getByRole('button',{name:'Tube’s-eye only',exact:true}).click();
   const eye=page.getByTestId('tube-eye-viewport').locator('canvas');
   const wait=state=>page.waitForFunction(state=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState===state,state);
   await wait('positioning');
   const optical=await eye.evaluate(c=>c.toDataURL());
   await openCollimation(page);
   await page.getByTestId('sim-expose').click();
   await wait('exposed');
   output.push({roomCode,optical,xray:await eye.evaluate(c=>c.toDataURL())});
   assert.deepEqual(errors,[]);
   await page.close();
  }
  assert.equal(output[0].optical,output[1].optical);
  assert.equal(output[0].xray,output[1].xray);
  if(id==='lat')assert.equal(output[0].roomCode,output[1].roomCode);
  else assert.notEqual(output[0].roomCode,output[1].roomCode);
  console.log(width,id,'tube-eye and exposure exact',id==='lat'?'lateral room exact':'same-surface full patient camera verified');
 }
}finally{await browser?.close();for(const server of servers)server.kill();}
