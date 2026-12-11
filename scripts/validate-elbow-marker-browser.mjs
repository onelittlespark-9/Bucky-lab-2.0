import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {chromium,webkit} from 'playwright';
import {expectClosedCollimation,openCollimation} from './browser-collimation.mjs';
const web=process.env.BROWSER==='webkit',port=web?4207:4208,url='http://127.0.0.1:'+port;
const out=process.env.ELBOW_MARKER_EVIDENCE??'browser-artifacts';
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',String(port),'--strictPort','--bypass-lock','--outDir',process.env.ELBOW_MARKER_DIST??'dist'],{stdio:'inherit'});
let browser;
try{
 await mkdir(out,{recursive:true});
 let ready=false;for(let i=0;i<80&&!ready;i++){try{ready=(await fetch(url)).ok;}catch{}if(!ready)await new Promise(r=>setTimeout(r,200));}
 assert.ok(ready);
 browser=web?await webkit.launch({headless:true}):await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-webgl','--disable-gpu','--no-sandbox']});
 for(const width of [390,1280]){
 const page=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:1,hasTouch:width===390,isMobile:width===390,reducedMotion:'reduce'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url);await page.getByRole('button',{name:'Radiography',exact:true}).click();
 const select=page.getByLabel('Left (L) marker on receptor'),preview=page.getByTestId('elbow-receptor-marker'),image=page.getByLabel('Simulated skeletal radiograph',{exact:true});
 async function enter(view){
  await page.locator('.area-card').filter({has:page.getByText('Elbow',{exact:true})}).click();
  await page.locator('.area-card').filter({has:page.getByText(view,{exact:true})}).click();
  await select.waitFor();
  await page.getByRole('button',{name:'Tube’s-eye only',exact:true}).click();
  assert.equal(await select.inputValue(),'');await expectClosedCollimation(page);
 }
 for(const view of ['AP','Lateral']){
  let excluded;
  for(const [placing,fieldWidth,fieldHeight,count] of [[false,170,150,0],[true,170,150,0],[true,260,170,57],[true,260,200,72]]){
   await enter(view);
   if(placing){
    await select.selectOption('upper-left');await preview.waitFor();
    assert.equal(await preview.locator('rect').count(),2);
    assert.ok(await page.getByTestId('sim-expose').isDisabled(),'A marker never opens the jaws');
    if(count===72){
     const original=await preview.innerHTML();
     await page.getByText('Positioning adjustments',{exact:true}).click();
     await page.getByLabel(/Patient horizontal translation/).fill('15');
     assert.equal(await preview.innerHTML(),original,'The marker stays fixed on the detector under patient motion');
     await page.getByLabel(/Patient horizontal translation/).fill('0');
    }
   }
   await openCollimation(page,fieldWidth,fieldHeight);
   await page.getByTestId('sim-expose').click();
   await image.waitFor();assert.equal(await image.getAttribute('data-receptor-marker-samples'),String(count));
   assert.equal(await preview.count(),0,'Acquired glyph must be detector data, not DOM decoration');
   assert.equal(await select.count(),0);
   const imageData=await image.evaluate(c=>c.toDataURL());
   if(!placing)excluded=imageData;
   else if(count===0)assert.equal(imageData,excluded,'Unexposed marker is indistinguishable from no marker');
   if(count===72){
    const stroke=await image.evaluate(c=>c.getContext('2d').getImageData(46,36,1,1).data[0]);
    assert.ok(stroke>175,'A physical stroke is visible in the canvas');
    if(width===390)await image.screenshot({path:`${out}/elbow-${view}-marker-${web?'webkit':'chromium'}.png`});
    await page.getByRole('button',{name:'Repeat / reposition',exact:true}).click();
    assert.equal(await select.inputValue(),'upper-left');
    await page.getByRole('button',{name:'Start fresh manual attempt',exact:true}).click();
    assert.equal(await select.inputValue(),'');await expectClosedCollimation(page);
   }
   await page.getByRole('button',{name:'← Change examination'}).click();
  }
  console.log(width,view,'absent, outside field, partly clipped and fully recorded marker verified');
 }
 assert.deepEqual(errors,[]);
 await page.close();
 }
}finally{await browser?.close();server.kill();}
