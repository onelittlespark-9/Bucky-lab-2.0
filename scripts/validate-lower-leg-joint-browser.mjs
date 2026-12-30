import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {openCollimation} from './browser-collimation.mjs';

const engine=process.env.BROWSER==='webkit'?webkit:chromium;
const browser=await engine.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:engine===chromium?['--disable-webgl','--disable-gpu','--no-sandbox']:[]});
const candidate=process.env.BASE_URL??'http://127.0.0.1:4173';
const baseline=process.env.LOWER_LEG_BASELINE;
const verifySeating=process.env.LOWER_LEG_VERIFY_SEATING==='1';
try{
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:1,hasTouch:width===390,isMobile:width===390,reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  const guide=page.getByTestId('lower-leg-joint-coverage');
  const canvas=page.getByTestId('registered-detector').locator('canvas');
  async function capture(url,projection,y,height){
   await page.goto(url);
   await page.getByRole('button',{name:'Radiography',exact:true}).click();
   const exams=page.locator('.exam-selection');
   for(const name of ['Tibia/fibula',projection])
    await exams.locator('.area-card').filter({has:page.getByText(name,{exact:true})}).click();
   await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>100);
   if(verifySeating&&url===candidate&&y===6){
    const lift=Number(await page.getByTestId('regional-workspace').getAttribute('data-lower-leg-support-mm'));
    assert.ok(Math.abs(lift-(projection==='AP'?-7.75:-10.327))<.005,'Use the finite support before mounting the shared views');
   }
   await page.getByRole('button',{name:'Manual exposure',exact:true}).click();
   await page.getByRole('slider',{name:/Vertical position/}).fill(String(y));
   await openCollimation(page,350,height);
   await page.getByTestId('sim-expose').click();
   await page.waitForFunction(()=>document.querySelector('[data-testid="registered-detector"] canvas')?.dataset.renderState==='exposed');
   assert.equal(await guide.count(),0,'No coverage answer before independent review');
   const actual=await canvas.evaluate(el=>el.toDataURL());
   await page.getByRole('textbox',{name:'Image evidence and rationale'}).fill('I checked whether both joint ends are in the captured frame.');
   await page.getByRole('region',{name:'Independent PLATECAANN review'}).getByRole('combobox').selectOption('Seek advice or further projections');
   await page.getByRole('button',{name:'Submit independent review'}).click();
   return actual;
  }
  async function check(knee,ankle){
   assert.equal(await page.getByTestId('lower-leg-knee-coverage').getAttribute('data-coverage'),knee);
   assert.equal(await page.getByTestId('lower-leg-ankle-coverage').getAttribute('data-coverage'),ankle);
   assert.equal(await page.getByText(/% of the teaching target rectangle captured/).count(),0);
   if(!baseline||page.url().startsWith(candidate)){
    const correction=page.getByTestId('directional-correction');
    assert.doesNotMatch(await correction.innerText(),/The teaching target fits within the captured field/,'Nominal target cannot override joint coverage');
    assert.equal(await correction.locator('[data-kind]').count(),0,'Do not infer a joint can be recovered by translation from a generic rectangle');
   }
  }
  async function checkFrozen(knee,ankle,action='Repeat / reposition'){
   await page.getByRole('button',{name:action,exact:true}).click();
   assert.equal(await guide.count(),0,'Previous critique must not be presented as live coverage');
   const frozen=page.getByTestId('previous-lower-leg-joint-coverage');
   await frozen.waitFor();
   assert.equal(await frozen.getByTestId('previous-lower-leg-knee-coverage').getAttribute('data-coverage'),knee);
   assert.equal(await frozen.getByTestId('previous-lower-leg-ankle-coverage').getAttribute('data-coverage'),ankle);
   await page.getByRole('slider',{name:/Vertical position/}).fill('0');
   assert.equal(await frozen.getByTestId('previous-lower-leg-knee-coverage').getAttribute('data-coverage'),knee,'Frozen verdict must describe last capture only');
   assert.equal(await frozen.getByTestId('previous-lower-leg-ankle-coverage').getAttribute('data-coverage'),ankle);
  }
  for(const projection of ['AP','Lateral']){
   const old=baseline?await capture(baseline,projection,6,430):null;
   const current=await capture(candidate,projection,6,430);
   await check('off-receptor','fits');
   if(old){
    if(verifySeating)assert.notEqual(current,old,'The actual moved leg must change projected magnification');
    else assert.equal(current,old,'Coverage feedback must not alter acquired image bytes');
   }
   await checkFrozen('off-receptor','fits');
   await capture(candidate,projection,6,344);
   await check('off-receptor','clipped');
   await checkFrozen('off-receptor','clipped');
   await capture(candidate,projection,-32,430);
   await check('fits','off-receptor');
   await checkFrozen('fits','off-receptor','Position patient');
   await page.getByTestId('sim-expose').click();
   await page.waitForFunction(()=>document.querySelector('[data-testid="registered-detector"] canvas')?.dataset.renderState==='exposed');
   assert.equal(await guide.count(),0,'Fresh exposure requires new independent review');
   assert.equal(await page.getByTestId('previous-lower-leg-joint-coverage').count(),0,'Fresh exposure discards prior coverage');
  }
  assert.deepEqual(errors,[]);
  await page.close();
  console.log(width,'px: AP and lateral review distinguishes field clipping from either off-receptor joint end');
 }
}finally{await browser.close();}
