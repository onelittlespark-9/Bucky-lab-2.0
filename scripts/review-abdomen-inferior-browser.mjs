import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {openCollimation} from './browser-collimation.mjs';

const url=process.env.BASE_URL??'http://127.0.0.1:4173';
const out=process.env.ABDOMEN_INFERIOR_EVIDENCE;
if(out)await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-webgl','--disable-gpu','--no-sandbox']});
try{
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:1,hasTouch:width===390,isMobile:width===390,reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  const captures=[];
  for(const patientY of [0,75]){
   await page.goto(url);
   await page.getByRole('button',{name:'Radiography',exact:true}).click();
   const exams=page.locator('.exam-selection');
   for(const name of ['Abdomen','AP supine'])await exams.locator('.area-card').filter({has:page.getByText(name,{exact:true})}).click();
   await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>100);
   await page.getByRole('button',{name:'Tube’s-eye only',exact:true}).click();
   const eye=page.getByTestId('tube-eye-viewport').locator('canvas');
   await page.waitForFunction(()=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState==='positioning');
   assert.ok(await page.evaluate(()=>performance.getEntriesByType('resource').some(x=>x.name.endsWith('/anatomy/registered-abdomen/density.bin'))));
   await page.getByRole('slider',{name:/Vertical position/}).fill(String(patientY));
   await openCollimation(page,350,430);
   const guide=page.getByRole('switch',{name:'Show recommended area of interest'});
   await guide.check();
   const coverage=page.getByTestId('abdomen-landmark-coverage');
   assert.match(await coverage.innerText(),/Bladder: within the field/);
   assert.match(await coverage.innerText(),/does not verify the pubic symphysis/);
   await guide.uncheck();
   await page.getByTestId('sim-expose').click();
   await page.waitForFunction(()=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState==='exposed');
   captures.push(await eye.evaluate(c=>c.toDataURL()));
   if(out)await eye.screenshot({path:out+'/'+width+'-y'+patientY+'.png'});
   assert.equal(await page.getByTestId('abdomen-landmark-coverage').count(),0);
  }
  assert.notEqual(...captures);
  assert.deepEqual(errors,[]);
  await page.close();
  console.log(width,'px: both physical exposures passed; bladder fits, source caveat remains');
 }
}finally{await browser.close();}
