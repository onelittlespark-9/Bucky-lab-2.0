import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium,webkit} from 'playwright';
import {expectStarterCollimation,openCollimation} from './browser-collimation.mjs';

const url='http://127.0.0.1:4189';
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js',...(process.env.BUCKY_DEV==='1'?[]:['preview']),'--host','127.0.0.1','--port','4189','--strictPort'],{stdio:'inherit'});
let browser;
try{
 let ready=false;
 for(let i=0;i<80;i++){try{if((await fetch(url)).ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,250));}
 assert.ok(ready,'Arm preview did not start');
 browser=process.env.BROWSER==='webkit'?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-gpu','--disable-webgl','--no-sandbox']});
 for(const width of [390,1280]){
  const touch=width===390,errors=[];
  const page=await browser.newPage({viewport:{width,height:844},isMobile:touch,hasTouch:touch,deviceScaleFactor:1,reducedMotion:'reduce'});
  page.on('pageerror',e=>errors.push(e.message));
  const activate=target=>touch?target.tap():target.click();
  for(const [region,projection,rotation,w,h,minimum] of [
   ['Wrist','PA',-25,180,240,28],['Wrist','Lateral',-25,180,240,22],['Forearm','Lateral',45,300,400,26],
   ['Hand','PA',0,180,240,25],['Hand','Oblique',0,180,240,9],
  ]){
   await page.goto(url);
   await activate(page.getByRole('button',{name:'Radiography',exact:true}));
   const selection=page.locator('.exam-selection');
   await activate(selection.locator('.area-card').filter({has:page.getByText(region,{exact:true})}));
   await activate(selection.locator('.area-card').filter({has:page.getByText(projection,{exact:true})}));
   const workspace=page.getByTestId('regional-workspace');
   const room=page.getByTestId('room-3d-canvas');
   await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>0);
   await expectStarterCollimation(page);
   const neutralOblique=region==='Hand'&&projection==='Oblique';
   const initialLift=Number(await workspace.getAttribute('data-distal-arm-support-mm'));
   if(neutralOblique)assert.ok(initialLift>9&&initialLift<11);
   else assert.equal(initialLift,0);
   const initial=await room.evaluate(c=>c.toDataURL());
   if(!neutralOblique){
    await page.getByRole('slider',{name:'Rotation (°)',exact:true}).fill(String(rotation));
    await page.getByRole('slider',{name:'Vertical position (mm)',exact:true}).fill('100');
    if(region==='Wrist')await page.getByRole('slider',{name:'Regional joint flexion',exact:true}).fill('-35');
    await page.waitForFunction(a=>document.querySelector('[data-testid="room-3d-canvas"]').toDataURL()!==a,initial);
   }
   assert.ok(Number(await workspace.getAttribute('data-distal-arm-support-mm'))>minimum);
   if(region==='Hand'||region==='Wrist'){
    const tilt=page.getByRole('slider',{name:'Regional joint flexion',exact:true});
    assert.equal(await tilt.getAttribute('min'),'-35');
    assert.equal(await tilt.getAttribute('max'),'20');
    assert.ok(await page.getByText('The small wrist bones move together here',{exact:false}).isVisible());
   }
   await activate(page.getByRole('button',{name:'Tube’s-eye only',exact:true}));
   const canvas=page.getByTestId('tube-eye-viewport').locator('canvas');
   await page.waitForFunction(()=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState==='positioning');
   assert.ok(Number(await canvas.getAttribute('data-anatomy-pixels'))>100);
   await openCollimation(page,neutralOblique?w:w-20,neutralOblique?h:h-20);
   await activate(page.getByTestId('sim-expose'));
   await page.waitForFunction(()=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState==='exposed');
   assert.ok(Number(await canvas.getAttribute('data-attenuating-pixels'))>100);
   const image=await canvas.evaluate(c=>{
    const values=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    const grey=new Set(values.filter((_,i)=>i%4===0));
    return [c.width,c.height,grey.size];
   });
   assert.deepEqual(image.slice(0,2),[w,h]);
   assert.ok(image[2]>30);
   if(process.env.ARM_SCREENSHOT)await canvas.screenshot({path:process.env.ARM_SCREENSHOT+'-'+width+'-'+region+'-'+projection+'.png'});
   console.log(width,region,projection,await workspace.getAttribute('data-distal-arm-support-mm')+' mm shared correction; actual exposure passed');
  }
  assert.deepEqual(errors,[]);
  await page.close();
 }
}finally{
 await browser?.close();server.kill();
}
