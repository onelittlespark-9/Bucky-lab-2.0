import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {chromium,webkit} from 'playwright';
import {closeCollimationForComparison,expectStarterCollimation,openCollimation} from './browser-collimation.mjs';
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
  assert.equal(await select.inputValue(),'');await expectStarterCollimation(page);
 }
 for(const view of ['AP','Lateral']){
  let excluded;
  for(const [placing,fieldWidth,fieldHeight,count] of [[false,170,150,0],[true,170,150,0],[true,260,170,57],[true,260,200,72]]){
   await enter(view);
   if(placing){
    await closeCollimationForComparison(page);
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
    assert.equal(await select.inputValue(),'');await expectStarterCollimation(page);
   }
   await page.getByRole('button',{name:'← Change examination'}).click();
  }
  // Match the exact guide to UI precision, without switching on assistance.
  await enter(view);
  await page.getByRole('button',{name:'Manual exposure',exact:true}).click();
  await openCollimation(page,216,173);
  await select.selectOption('upper-left');
  await page.getByTestId('sim-expose').click();
  // The 173 mm field starts on row 33's centre (33.5 mm), not
  // after that row. Three stem samples are therefore retained there.
  // 13 visible rows of a 3 mm stem and the 24 extra foot cells.
  const centredCellCount=(46-Math.ceil((240-173)/2-.5))*3+24;
  assert.equal(centredCellCount,63);
  await image.waitFor();assert.equal(await image.getAttribute('data-receptor-marker-samples'),String(centredCellCount));
  await page.getByRole('button',{name:'Repeat / reposition',exact:true}).click();
  if(width===1280&&!web){
   await select.focus();
   await page.keyboard.press('Home');await page.keyboard.press('ArrowDown');
   assert.equal(await select.inputValue(),'upper-left-inboard','Native keyboard can choose the inboard placement');
  }else await select.selectOption('upper-left-inboard');
  await preview.waitFor();
  const x=page.getByLabel('Collimation width (mm)',{exact:true}),y=page.getByLabel('Collimation height (mm)',{exact:true});
  assert.deepEqual([await x.inputValue(),await y.inputValue()],['216','173'],'Moving the marker must not widen the field');
  await page.getByTestId('sim-expose').click();
  await image.waitFor();assert.equal(await image.getAttribute('data-receptor-marker-samples'),'72');
  const check=await image.evaluate(c=>c.getContext('2d').getImageData(64,49,1,1).data[0]);
  assert.ok(check>175);
  if(width===390)await image.screenshot({path:`${out}/elbow-${view}-marker-inboard-${web?'webkit':'chromium'}.png`});
  assert.equal(await preview.count(),0);
  const review=page.getByRole('region',{name:'Independent PLATECAANN review'});
  await review.waitFor();
  assert.equal(await page.getByTestId('manual-exposure-critique').count(),0,'No automated feedback before independent review');
  assert.ok(await review.getByRole('button',{name:'Submit independent review'}).isDisabled());
  await review.getByLabel('Image evidence and rationale').fill('The full L is visible inside the field, separate from the elbow.');
  await review.getByLabel('Acquisition decision').selectOption({label:'Accept'});
  await review.getByRole('button',{name:'Submit independent review'}).click();
  assert.match(await page.getByTestId('manual-exposure-critique').innerText(),/Your decision: Accept/);
  await page.getByRole('button',{name:'← Change examination'}).click();
  console.log(width,view,'full, clipped, excluded and inboard at fixed field verified, independent manual review retained');
 }
 assert.deepEqual(errors,[]);
 await page.close();
 }
}finally{await browser?.close();server.kill();}
