import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {expectStarterCollimation,openCollimation} from './browser-collimation.mjs';

const url=process.env.BUCKY_BASE_URL??'http://127.0.0.1:4173';
const baseline=process.env.AP_HIP_BASELINE_URL,out=process.env.AP_HIP_EVIDENCE_DIR;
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
  const adjustment=()=>workspace.getAttribute('data-ap-hip-support-mm');
  const open=async(base,region,projection)=>{
   await page.goto(base);
   await page.getByRole('button',{name:'Radiography',exact:true}).click();
   await page.locator('.exam-selection .area-card').filter({has:page.getByText(region,{exact:true})}).click();
   await page.locator('.exam-selection .area-card').filter({has:page.getByText(projection,{exact:true})}).click();
   await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>400);
   await expectStarterCollimation(page);
  };
  const run=async(base,region,projection,id,rotation=0)=>{
   await open(base,region,projection);
   if(rotation)await page.getByLabel(/^Rotation/).fill(String(rotation));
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
  const before=baseline?await run(baseline,'Hip','AP','rotated-baseline',40):null;
  const after=await run(url,'Hip','AP','rotated-candidate',40);
  assert.ok(Number(after.lift)>50&&Number(after.lift)<70,after.lift);
  if(before){
   assert.notEqual(after.room,before.room);
   assert.notEqual(after.eye,before.eye);
   assert.notEqual(after.exposure,before.exposure);
  }
  const neutral=await run(url,'Hip','AP','neutral-candidate');
  assert.equal(neutral.lift,'0.00');
  if(baseline){
   const original=await run(baseline,'Hip','AP','neutral-baseline');
   assert.deepEqual([neutral.room,neutral.eye,neutral.exposure],[original.room,original.eye,original.exposure]);
  }
  async function adapted(base){
   await page.goto(base);
   await page.getByRole('button',{name:'Radiography',exact:true}).click();
   await page.getByRole('region',{name:'Adapted views',exact:true}).getByRole('button',{name:/Horizontal-beam lateral hip/}).click();
   const preview=page.getByTestId('adapted-hip-detector-preview');
   await page.waitForFunction(()=>Number(document.querySelector('[data-testid="adapted-hip-detector-preview"]')?.dataset.anatomyPixels)>0);
   assert.equal(await page.getByTestId('sim-expose').count(),0);
   return capture(preview,'adapted');
  }
  const adaptedCandidate=await adapted(url);
  if(baseline)assert.equal(adaptedCandidate,await adapted(baseline));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);
  await page.close();
  console.log(width+' px: AP hip room, tube-eye and exposure passed; adapted hip remains positioning-only');
 }
}finally{await browser.close();}
