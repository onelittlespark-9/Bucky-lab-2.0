import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium,webkit} from 'playwright';
import {expectStarterCollimation,openCollimation} from './browser-collimation.mjs';

const url=process.env.BASE_URL??'http://127.0.0.1:4215';
const server=process.env.BASE_URL?null:spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4215','--strictPort'],{stdio:'inherit'});
const wk=process.env.BROWSER==='webkit';
let browser;
try{
 let ready=false;
 for(let i=0;i<120;i++){
  try{if((await fetch(url)).ok){ready=true;break}}catch{}
  await new Promise(r=>setTimeout(r,250));
 }
 assert.ok(ready);
 browser=wk?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-webgl','--disable-gpu']});
 for(const width of [390,1280]){
  const touch=width===390,errors=[];
  const page=await browser.newPage({viewport:{width,height:900},isMobile:touch,hasTouch:touch,deviceScaleFactor:1,reducedMotion:'reduce'});
  const click=l=>touch?l.tap():l.click();
  page.on('pageerror',e=>errors.push(e.message));
  for(const [region,projection] of [['Chest','PA erect'],['Abdomen','AP supine']]){
   await page.goto(url);
   await click(page.getByRole('button',{name:'Radiography',exact:true}));
   const exams=page.locator('.exam-selection');
   await click(exams.locator('.area-card').filter({has:page.getByText(region,{exact:true})}));
   await click(exams.locator('.area-card').filter({has:page.getByText(projection,{exact:true})}));
   await page.waitForFunction(()=>document.querySelector('[data-testid="regional-workspace"]')?.dataset.anatomyState==='ready');
   const readout=page.getByTestId('detector-readout'),counts=page.getByTestId('detector-recorded-counts');
   const exposure=async()=>{
    await click(page.getByTestId('sim-expose'));
    await page.waitForFunction(()=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState==='exposed');
    assert.equal(await readout.count(),0,'A manual learner submits independent review before detector feedback');
    assert.equal(await page.getByTestId('manual-exposure-critique').count(),0);
    await page.getByLabel('Image evidence and rationale').fill('I checked the simulated field and visible structures before reviewing signal.');
    await page.getByLabel('Acquisition decision').selectOption({label:'Seek advice or further projections'});
    await click(page.getByRole('button',{name:'Submit independent review',exact:true}));
    await click(readout.getByText('Detector signal (simulated)',{exact:true}));
    const n=Number(await counts.innerText());
    assert.ok(n>0);
    return n;
   };
   const repeat=async()=>{
    await click(page.getByRole('button',{name:'Repeat / reposition',exact:true}));
    assert.equal(await readout.count(),0,'Do not carry stale counts into positioning or a repeat');
   };
   await click(page.getByRole('button',{name:'Manual exposure',exact:true}));
   await expectStarterCollimation(page);
   await click(page.getByRole('button',{name:'Tube’s-eye only',exact:true}));
   await openCollimation(page,220,260);
   const ungridded=await exposure();
   await repeat();
   await click(page.getByRole('button',{name:'Grid in',exact:true}));
   const gridded=await exposure();
   assert.ok(gridded<ungridded*.78&&gridded>ungridded*.25,'Actual recorded count must respond to grid, not remain a fixed proxy');
   await repeat();
   await page.getByRole('slider',{name:'Technique mAs',exact:true}).fill('10');
   const high=await exposure();
   assert.ok(high>gridded*1.90&&high<gridded*2.10,'At this unsaturated exposure, doubling mAs should approximately double the counts');
   if(region==='Chest'){
    const frame=page.getByTestId('tube-eye-viewport').locator('canvas');
    const old=await frame.evaluate(c=>c.toDataURL());
    await page.getByRole('slider',{name:'Chest brightness',exact:true}).fill('20');
    await page.waitForFunction(before=>document.querySelector('[data-testid="tube-eye-viewport"] canvas').toDataURL()!==before,old);
    assert.equal(Number(await counts.innerText()),high,'Post-processing must not alter recorded detector counts');
   }
   if(process.env.SIGNAL_SCREENSHOTS&&width===390)await readout.screenshot({path:`${process.env.SIGNAL_SCREENSHOTS}-${region}-${wk?'wk':'cr'}.png`});
   console.log(`${wk?'WebKit':'Chromium'} ${width}px ${region}: no grid ${ungridded}, grid ${gridded}, double mAs ${high}`);
  }
  // Elbow uses a separate Radiography workspace but the same console.
  await page.goto(url);
  await click(page.getByRole('button',{name:'Radiography',exact:true}));
  const exams=page.locator('.exam-selection');
  for(const name of ['Elbow','AP'])await click(exams.locator('.area-card').filter({has:page.getByText(name,{exact:true})}));
  await page.waitForFunction(()=>{const e=document.querySelector('[data-testid="sim-expose"]');return e instanceof HTMLButtonElement&&!e.disabled;});
  await expectStarterCollimation(page);
  await click(page.getByRole('button',{name:'Tube’s-eye only',exact:true}));
  await openCollimation(page,220,200);
  await click(page.getByTestId('sim-expose'));
  const readout=page.getByTestId('detector-readout');
  await click(readout.getByText('Detector signal (simulated)',{exact:true}));
  assert.ok(Number(await page.getByTestId('detector-recorded-counts').innerText())>0);
  assert.equal(await page.getByTestId('manual-exposure-critique').count(),0,'Preset stays unscored');
  await click(page.getByRole('button',{name:'Repeat / reposition',exact:true}));
  assert.equal(await readout.count(),0);
  console.log(`${wk?'WebKit':'Chromium'} ${width}px Elbow AP: preset readout without an independent-critique screen`);
  assert.deepEqual(errors,[]);
  await page.close();
 }
}finally{await browser?.close();server?.kill();}
