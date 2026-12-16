import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {expectStarterCollimation,openCollimation} from './browser-collimation.mjs';

const engine=process.env.BROWSER==='webkit'?webkit:chromium;
const browser=await engine.launch(engine===webkit?{}:{executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-webgl','--disable-gpu']});
try{
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:870},isMobile:width<500,hasTouch:width<500});
  const errs=[];page.on('pageerror',e=>errs.push(e.message));
  await page.goto(process.env.BUCKY_BASE_URL??'http://127.0.0.1:4173');
  await page.getByRole('button',{name:'Radiography',exact:true}).click();
  const exams=page.locator('.exam-selection');
  for(const name of ['Shoulder','AP'])await exams.locator('.area-card').filter({has:page.getByText(name,{exact:true})}).click();
  const room=page.getByTestId('regional-workspace');
  await page.waitForFunction(()=>document.querySelector('[data-testid="regional-workspace"]')?.dataset.anatomyState==='ready');
  await expectStarterCollimation(page);
  assert.equal(await room.getAttribute('data-shoulder-support-mm'),'0.000');
  await page.getByRole('button',{name:'Tube’s-eye only',exact:true}).click();
  const rotation=page.getByRole('slider',{name:'Patient rotation (°)',exact:true});
  await rotation.fill('40');
  await page.waitForFunction(()=>Number(document.querySelector('[data-testid="regional-workspace"]')?.dataset.shoulderSupportMm)>27);
  assert.ok(Number(await room.getAttribute('data-shoulder-support-mm'))<29);
  await openCollimation(page,208,256);
  await page.getByTestId('sim-expose').click();
  const image=page.getByLabel('Regional skeletal radiograph',{exact:true});await image.waitFor();
  assert.ok(Number(await image.getAttribute('data-attenuating-pixels'))>1000);
  assert.deepEqual(await image.evaluate(c=>[c.width,c.height]),[240,300]);
  assert.ok(Number(await room.getAttribute('data-shoulder-support-mm'))>27);
  assert.deepEqual(errs,[]);
  await page.close();
  console.log(engine.name(),width,'upright AP shoulder geometry and exposed frame');
 }
}finally{await browser.close();}
