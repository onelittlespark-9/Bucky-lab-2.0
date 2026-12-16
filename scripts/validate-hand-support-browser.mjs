import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {expectStarterCollimation,openCollimation} from './browser-collimation.mjs';

const url=process.env.BUCKY_BASE_URL??'http://127.0.0.1:4173';
const baseline=process.env.HAND_BASELINE_URL,out=process.env.HAND_EVIDENCE_DIR;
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
  const adjustment=(region)=>workspace.getAttribute(region==='Hip'?'data-ap-hip-support-mm':'data-hand-support-mm');
  const open=async(base,region,projection)=>{
   await page.goto(base);
   await page.getByRole('button',{name:'Radiography',exact:true}).click();
   await page.locator('.exam-selection .area-card').filter({has:page.getByText(region,{exact:true})}).click();
   await page.locator('.exam-selection .area-card').filter({has:page.getByText(projection,{exact:true})}).click();
   await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>400);
   await expectStarterCollimation(page);
  };
  const run=async(base,region,projection,id,rotation=0,x=0,y=0)=>{
   await open(base,region,projection);
   if(rotation)await page.getByLabel(/^Rotation/).fill(String(rotation));
   if(x)await page.getByLabel(/^Horizontal position/).fill(String(x));
   if(y)await page.getByLabel(/^Vertical position/).fill(String(y));
   const lift=await adjustment(region);
   const r=await capture(room,id+'-room');
   await page.getByRole('button',{name:'Tube’s-eye only',exact:true}).click();
   await page.waitForFunction(()=>document.querySelector('[data-testid="registered-detector"] canvas')?.dataset.renderState==='positioning');
   const eye=await capture(canvas,id+'-eye');
   await openCollimation(page);
   await page.getByTestId('sim-expose').click();
   await page.waitForFunction(()=>document.querySelector('[data-testid="registered-detector"] canvas')?.dataset.renderState==='exposed');
   assert.ok(Number(await canvas.getAttribute('data-attenuating-pixels'))>1000);
   assert.equal(await adjustment(region),lift);
   return {room:r,eye,exposure:await capture(canvas,id+'-xray'),lift};
  };
  for(const [projection,id,rotation,x,y,correction] of [
   ['PA','pa-offset',25,-50,65,21.63],
   ['Oblique','oblique-neutral',0,0,0,9.81],
  ]){
   const before=baseline?await run(baseline,'Hand',projection,id+'-before',rotation,x,y):null;
   const after=await run(url,'Hand',projection,id+'-after',rotation,x,y);
   assert.ok(Math.abs(Number(after.lift)-correction)<.02,after.lift);
   if(before){
    assert.notEqual(after.room,before.room);
    assert.notEqual(after.eye,before.eye);
    assert.notEqual(after.exposure,before.exposure);
   }
  }
  for(const [region,projection,id,rotation] of [['Hand','PA','neutral',0],['Hip','AP','hip-control',40]]){
   const after=await run(url,region,projection,id+'-after',rotation);
   assert.equal(after.lift,region==='Hand'?'0.00':'55.49');
   if(baseline){
    const before=await run(baseline,region,projection,id+'-before',rotation);
    assert.deepEqual([after.room,after.eye,after.exposure],[before.room,before.eye,before.exposure]);
   }
  }
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);
  await page.close();
  console.log(width+' px: moved PA and default oblique use corrected hands; neutral PA and rotated AP hip controls unchanged');
 }
}finally{await browser.close();}
