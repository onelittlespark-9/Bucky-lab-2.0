import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium,webkit} from 'playwright';
import {expectStarterCollimation,openCollimation} from './browser-collimation.mjs';

// Use the built app, not an isolated slider or synthetic projection.
const base=process.env.BUCKY_BASE_URL??'http://127.0.0.1:4194';
const server=process.env.BUCKY_BASE_URL?null:spawn(process.execPath,
 ['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4194','--strictPort'],{stdio:'inherit'});
let browser;
try{
 let ready=false;
 for(let n=0;n<80;n++){
  try{if((await fetch(base)).ok){ready=true;break;}}catch{}
  await new Promise(r=>setTimeout(r,250));
 }
 assert.ok(ready,'Built app preview did not start');
 browser=process.env.BROWSER==='webkit'?await webkit.launch():
  await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,
   args:['--disable-webgl','--disable-gpu','--no-sandbox']});
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:844},isMobile:width<500,hasTouch:width<500,reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',err=>errors.push(String(err)));
  await page.goto(base);
  await page.getByRole('button',{name:'Radiography',exact:true}).click();
  await page.getByRole('button',{name:/^Shoulder\s+AP/}).click();
  await page.locator('.area-card').filter({has:page.getByText('AP',{exact:true})}).click();
  await page.waitForFunction(()=>document.querySelector('[data-testid="regional-workspace"]')?.dataset.anatomyState==='ready');
  await expectStarterCollimation(page);
  const limitation=page.getByTestId('shoulder-arm-rotation-limit');
  assert.match(await limitation.innerText(),/does not rotate the upper arm independently/);
  const yaw=page.getByRole('slider',{name:'Patient rotation (°)',exact:true});
  assert.equal(await yaw.inputValue(),'0');
  await page.getByRole('button',{name:'Manual exposure',exact:true}).click();
  await yaw.fill('20');
  assert.equal(await yaw.inputValue(),'20');
  await page.getByRole('switch',{name:'Show recommended area of interest'}).check();
  await page.getByRole('button',{name:'Tube’s-eye only',exact:true}).click();
  const marker=page.getByRole('img',{name:'Model shoulder joint centre'});
  await marker.waitFor({state:'visible'});
  const point=await marker.evaluate(el=>[parseFloat(el.style.left)*2.4,parseFloat(el.style.top)*3]);
  assert.ok(Math.hypot(point[0]-120,point[1]-150)>20);
  await page.getByRole('slider',{name:'Horizontal position (mm)',exact:true}).fill('20');
  const moved=await marker.evaluate(el=>parseFloat(el.style.left)*2.4);
  assert.ok(moved-point[0]>20,'Patient displacement should project with magnification');
  await page.getByRole('button',{name:'Start fresh manual attempt',exact:true}).click();
  assert.equal(await marker.count(),0);
  await yaw.fill('20');
  await openCollimation(page,198,242);
  await page.getByTestId('sim-expose').click();
  await page.waitForFunction(()=>document.querySelector('canvas[aria-label="Regional skeletal radiograph"]')?.dataset.renderState==='exposed');
  const canvas=page.locator('canvas[aria-label="Regional skeletal radiograph"]');
  assert.ok(Number(await canvas.getAttribute('data-attenuating-pixels'))>1000);
  assert.equal(await canvas.getAttribute('width'),'240');
  assert.equal(await canvas.getAttribute('height'),'300');
  await page.getByLabel('Image evidence and rationale').fill('Field receives an image, but this adjustment moved the entire patient.');
  await page.getByLabel('Acquisition decision').selectOption('Seek advice or further projections');
  await page.getByRole('button',{name:'Submit independent review'}).click();
  const critique=page.getByTestId('manual-exposure-critique');
  assert.match(await critique.innerText(),/Whole-patient rotation 20°/);
  const readout=await critique.getByTestId('shoulder-centring-review').innerText();
  assert.match(readout,/projected shoulder joint centre/);
  const residual=readout.match(/: ([-.0-9]+) mm horizontal, ([-.0-9]+) mm vertical/).slice(1).map(Number);
  assert.ok(Math.abs(residual[0]-(120-point[0]))<.11&&Math.abs(residual[1]-(150-point[1]))<.11);
  assert.equal(await marker.count(),0,'Independent critique must not turn on the setup hint');
  assert.match(await critique.getByTestId('shoulder-arm-rotation-review').innerText(),/Arm rotation was not assessed/);
  assert.ok(!/Axial rotation adjustment/.test(await critique.innerText()));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
  assert.deepEqual(errors,[]);
  await page.close();
  console.log(`AP shoulder ${process.env.BROWSER??'chromium'} ${width}: whole-patient control, finite exposure and independent review.`);
 }
}finally{await browser?.close();server?.kill();}
