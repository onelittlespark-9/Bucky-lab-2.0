import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium,webkit} from 'playwright';
import {expectStarterCollimation,openCollimation} from './browser-collimation.mjs';

const base=process.env.BUCKY_BASE_URL??'http://127.0.0.1:4193';
const server=process.env.BUCKY_BASE_URL?null:spawn(process.execPath,
 ['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4193','--strictPort'],{stdio:'inherit'});
let browser;
try{
 let ready=false;
 for(let n=0;n<80;n++){
  try{if((await fetch(base)).ok){ready=true;break;}}catch{}
  await new Promise(r=>setTimeout(r,250));
 }
 assert.ok(ready,'Built app preview did not start');
 browser=process.env.BROWSER==='webkit'?await webkit.launch():await chromium.launch(
  {executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-webgl','--disable-gpu','--no-sandbox']});
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:844},isMobile:width<500,hasTouch:width<500,reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto(base);
  await page.getByRole('button',{name:'Radiography',exact:true}).click();
  await page.getByRole('button',{name:/^Hip\s+AP/}).click();
  await page.locator('.area-card').filter({has:page.getByText('AP',{exact:true})}).click();
  await page.waitForFunction(()=>document.querySelector('[data-testid="regional-workspace"]')?.dataset.anatomyState==='ready');
  const sides=page.getByRole('region',{name:'AP hip side'}),left=sides.getByRole('button',{name:'Left hip',exact:true}),
        right=sides.getByRole('button',{name:'Right hip',exact:true}),canvas=page.locator('[data-testid="tube-eye-viewport"] canvas');
  const frame=()=>canvas.evaluate(el=>el.toDataURL());
  const current=(v)=>page.waitForFunction(v=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState===v,v);
  const label=page.getByLabel('Selected hip, not an exposure marker');
  const shoot=async(side)=>{
   await openCollimation(page,208,250);
   await page.getByTestId('sim-expose').click();
   await current('exposed');
   assert.equal(await label.innerText(),side+' hip');
   assert.equal(await canvas.getAttribute('width'),'240');assert.equal(await canvas.getAttribute('height'),'300');
   assert.ok(Number(await canvas.getAttribute('data-attenuating-pixels'))>15000);
   return await frame();
  };
  await expectStarterCollimation(page);
  assert.equal(await left.getAttribute('aria-pressed'),'true');
  await current('positioning');const leftSetup=await frame();
  const leftFilm=await shoot('Left');
  await right.click();
  await expectStarterCollimation(page);await current('positioning');
  assert.equal(await label.count(),0,'A side switch must clear the old exposure');
  assert.equal(await right.getAttribute('aria-pressed'),'true');
  assert.notEqual(await frame(),leftSetup,'The selected side changes the posed source');
  const rightFilm=await shoot('Right');
  assert.notEqual(rightFilm,leftFilm);
  await page.getByRole('button',{name:'Manual exposure',exact:true}).click();
  await page.getByRole('button',{name:'Start fresh manual attempt',exact:true}).click();
  assert.equal(await right.getAttribute('aria-pressed'),'true');
  await expectStarterCollimation(page);
  await page.getByRole('slider',{name:'Patient rotation (°)',exact:true}).fill('15');
  await shoot('Right');
  await page.getByLabel('Image evidence and rationale').fill('Model test of side and whole-patient rotation.');
  await page.getByLabel('Acquisition decision').selectOption('Seek advice or further projections');
  await page.getByRole('button',{name:'Submit independent review'}).click();
  const review=page.getByTestId('manual-exposure-critique');
  assert.match(await review.innerText(),/Whole-patient rotation 15°/);
  assert.match(await review.innerText(),/does not assess independent femoral rotation/);
  await left.click();
  await expectStarterCollimation(page);await current('positioning');
  assert.equal(await label.count(),0);assert.equal(await review.count(),0);
  assert.equal(await frame(),leftSetup,'Returning to the left restores the original neutral patient pose');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('AP hip',process.env.BROWSER??'chromium',width,': native left and right exposure, no stale frame, manual review.');
 }
}finally{await browser?.close();server?.kill();}
