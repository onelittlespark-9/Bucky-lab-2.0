import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {openCollimation} from './browser-collimation.mjs';

const before=process.env.HIP_BASELINE_URL,after=process.env.HIP_CANDIDATE_URL;
assert.ok(after,'Provide the built candidate URL');
const browser=process.env.BROWSER==='webkit'?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-gpu','--disable-webgl']});
try{
 for(const width of [390,1280])for(const scenario of ['guide','preset','unaided']){
  const frames=[];
  for(const [candidate,url] of [[false,before],[true,after]]){
   if(!url)continue;
   const page=await browser.newPage({viewport:{width,height:844},isMobile:width===390,hasTouch:width===390,reducedMotion:'reduce'});
   try{
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(url);
    await page.getByRole('button',{name:'Radiography',exact:true}).click();
    await page.getByRole('button',{name:/^Hip\s+AP/}).click();
    await page.locator('.area-card').filter({has:page.getByText('AP',{exact:true})}).click();
    await page.getByRole('button',{name:'Tube’s-eye only',exact:true}).click();
    const eye=page.getByTestId('tube-eye-viewport');
    const capture=eye.locator('canvas[data-render-state="exposed"]');
    await eye.locator('canvas[data-render-state="positioning"]').waitFor({timeout:45000});
    if(scenario==='preset')await page.getByRole('button',{name:'Preset exposure',exact:true}).click();
    const manual=page.getByRole('button',{name:'Manual exposure',exact:true});
    await manual.click();
    const kvp=page.getByRole('slider',{name:'Technique kVp',exact:true});
    await kvp.fill('82');
    const guide=page.getByRole('switch',{name:'Show recommended area of interest'});
    if(scenario==='guide'){
     await guide.check();
     await page.getByTestId('recommended-aoi').waitFor();
     await guide.uncheck();
    }
    const fresh=page.getByRole('button',{name:'Start fresh manual attempt',exact:true});
    const review=page.getByRole('region',{name:'Independent PLATECAANN review'});
    const assisted=scenario!=='unaided';
    assert.equal(await fresh.count(),assisted?1:0);
    await page.getByRole('button',{name:'Right hip',exact:true}).click();
    assert.equal(await guide.isChecked(),false);
    assert.equal(await manual.getAttribute('aria-pressed'),'true');
    assert.equal(await kvp.inputValue(),'82','Side switch is not a fresh technique attempt');
    assert.equal(await fresh.count(),candidate&&assisted?1:0);
    await openCollimation(page);
    await page.getByTestId('sim-expose').click();await capture.waitFor({timeout:45000});
    frames.push(await capture.evaluate(c=>c.toDataURL()));
    assert.equal(await review.count(),candidate&&assisted?0:1);
    assert.equal(await page.getByTestId('manual-exposure-critique').count(),0);
    if(candidate&&assisted){
     await fresh.click();
     assert.equal(await fresh.count(),0);
     assert.equal(await kvp.inputValue(),'70','Fresh attempt resets the technique');
     await openCollimation(page);
     await page.getByTestId('sim-expose').click();await capture.waitFor({timeout:45000});
     await review.waitFor();
     await page.getByLabel('Image evidence and rationale').fill('I checked the captured image and the receptor field.');
     await review.getByRole('combobox').selectOption('Seek advice or further projections');
     await review.getByRole('button',{name:'Submit independent review'}).click();
     await page.getByTestId('manual-exposure-critique').waitFor();
    }
    assert.deepEqual(errors,[]);
   }finally{await page.close();}
  }
  if(before)assert.equal(frames[0],frames[1],'Aid history must not change the acquired pixels');
  console.log(width,scenario,'passed');
 }
}finally{await browser.close();}
