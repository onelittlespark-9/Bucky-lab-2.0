import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium,webkit} from 'playwright';
import {openCollimation} from './browser-collimation.mjs';

const url='http://127.0.0.1:4191';
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js',...process.env.BUCKY_DEV==='1'?[]:['preview'],'--host','127.0.0.1','--port','4191','--strictPort'],{stdio:'inherit'});
let browser;
try {
 let ready=false;
 for(let i=0;i<80;i++){try{if((await fetch(url)).ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,250));}
 assert.ok(ready);
 browser=await (process.env.BROWSER==='webkit'?webkit.launch():chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-gpu','--disable-webgl','--no-sandbox']}));
 for(const width of [390,1280]){
  const mobile=width===390, errors=[];
  const page=await browser.newPage({viewport:{width,height:844},isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'});
  page.on('pageerror',err=>errors.push(err.message));
  const btn=name=>page.getByRole('button',{name,exact:true});
  const region=page.locator('.exam-selection .area-card');
  for(const projection of ['AP','Lateral']){
   await page.goto(url);
   await btn('Radiography').click();
   await region.filter({has:page.getByText('Forearm',{exact:true})}).click();
   await region.filter({has:page.getByText(projection,{exact:true})}).click();
   await page.locator('[data-anatomy-state="ready"]').waitFor();
   if(projection==='Lateral')assert.ok(await page.getByText(/does not model 90° elbow flexion/).isVisible());
   await btn('Manual exposure').click();
   await btn('Tube’s-eye only').click();
   const results=page.getByTestId('forearm-end-coverage');
   for(const [height,centre,patientY,elbow,wrist] of [
    [400,0,0,'fits','fits'],
    [344,28,0,'clipped','fits'],
    [348,-26,0,'fits','clipped'],
    [400,0,100,'off-receptor','fits'],
   ]){
    assert.equal(await results.count(),0);
    await page.getByRole('slider',{name:'Vertical position (mm)',exact:true}).fill(String(patientY));
    await openCollimation(page,300,height);
    await page.getByLabel('Vertical centring (mm)',{exact:true}).fill(String(centre));
    await page.getByTestId('sim-expose').click();
    const canvas=page.locator('[data-testid="tube-eye-viewport"] canvas[data-render-state="exposed"]');
    await canvas.waitFor();
    assert.ok(Number(await canvas.getAttribute('data-attenuating-pixels'))>100);
    assert.equal(await results.count(),0,'No feedback before independent review');
    await page.getByLabel('Image evidence and rationale').fill('Check both joint ends against the exposure.');
    await page.getByLabel('Acquisition decision').selectOption(elbow==='fits'&&wrist==='fits'?'Accept':'Repeat with correction');
    await btn('Submit independent review').click();
    assert.equal(await page.getByTestId('forearm-elbow-coverage').getAttribute('data-coverage'),elbow);
    assert.equal(await page.getByTestId('forearm-wrist-coverage').getAttribute('data-coverage'),wrist);
    await btn('Position patient').click();
   }
   console.log(width,projection,'full field, elbow clip, wrist clip and off-receptor reviewed');
  }
  assert.deepEqual(errors,[]);
  await page.close();
 }
}finally{await browser?.close();server.kill();}
