import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {expectClosedCollimation,openCollimation} from './browser-collimation.mjs';

const url=process.env.BUCKY_BASE_URL??'http://127.0.0.1:4173';
const baseline=process.env.UPPER_ARM_BASELINE_URL,out=process.env.UPPER_ARM_EVIDENCE_DIR;
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-gpu']});
try{
 if(out)await mkdir(out,{recursive:true});
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:850},isMobile:width===390,hasTouch:width===390,deviceScaleFactor:1,reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  const room=page.getByTestId('room-3d-canvas');
  const workspace=page.getByTestId('regional-workspace');
  const canvas=page.getByTestId('registered-detector').locator('canvas');
  const capture=async(el,key)=>{
   const data=await el.evaluate(c=>c.toDataURL());
   if(out)await writeFile(out+'/'+width+'-'+key+'.png',Buffer.from(data.split(',')[1],'base64'));
   return data;
  };
  const adjustment=()=>workspace.getAttribute('data-upper-arm-support-mm');
  const open=async(base,region,projection)=>{
   await page.goto(base);
   await page.getByRole('button',{name:'Radiography',exact:true}).click();
   await page.locator('.exam-selection .area-card').filter({has:page.getByText(region,{exact:true})}).click();
   await page.locator('.exam-selection .area-card').filter({has:page.getByText(projection,{exact:true})}).click();
   await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>400);
   await expectClosedCollimation(page);
  };
  const run=async(base,region,projection,id)=>{
   await open(base,region,projection);
   const lift=await adjustment();
   const r=await capture(room,id+'-room');
   await page.getByRole('button',{name:'Tube’s-eye only',exact:true}).click();
   await page.waitForFunction(()=>document.querySelector('[data-testid="registered-detector"] canvas')?.dataset.renderState==='positioning');
   const eye=await capture(canvas,id+'-eye');
   await openCollimation(page);
   await page.getByTestId('sim-expose').click();
   await page.waitForFunction(()=>document.querySelector('[data-testid="registered-detector"] canvas')?.dataset.renderState==='exposed');
   assert.ok(Number(await canvas.getAttribute('data-attenuating-pixels'))>1000);
   assert.equal(await adjustment(),lift);
   return {room:r,eye,exposure:await capture(canvas,id+'-xray'),lift};
  };
  const before=baseline?await run(baseline,'Humerus','Lateral','lateral-baseline'):null;
  const after=await run(url,'Humerus','Lateral','lateral-candidate');
  assert.equal(after.lift,'97.70');
  if(before){
   assert.notEqual(after.room,before.room);
   assert.notEqual(after.eye,before.eye);
   assert.notEqual(after.exposure,before.exposure);
  }
  if(baseline){
   const a=await run(baseline,'Humerus','AP','ap-baseline'),b=await run(url,'Humerus','AP','ap-candidate');
   assert.equal(b.lift,'0.00');
   assert.deepEqual([a.room,a.eye,a.exposure],[b.room,b.eye,b.exposure]);
  }
  await open(url,'Shoulder','AP');
  assert.equal(await adjustment(),'0.00');
  const rotate=page.getByLabel(/^Rotation/);
  await rotate.fill('40');
  await page.waitForFunction(()=>document.querySelector('[data-testid="regional-workspace"]')?.dataset.upperArmSupportMm==='28.18');
  await rotate.fill('0');
  assert.equal(await adjustment(),'0.00');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);
  await page.close();
  console.log(width+' px: lateral humerus and neutral/rotated upper-arm controls passed');
 }
}finally{await browser.close();}
