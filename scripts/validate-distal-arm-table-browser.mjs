import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
import {expectClosedCollimation,openCollimation} from './browser-collimation.mjs';

const url='http://127.0.0.1:4189';
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js',...(process.env.BUCKY_DEV==='1'?[]:['preview']),'--host','127.0.0.1','--port','4189','--strictPort'],{stdio:'inherit'});
let browser;
try{
 let ready=false;
 for(let i=0;i<80;i++){try{if((await fetch(url)).ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,250));}
 assert.ok(ready,'Arm preview did not start');
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-gpu','--disable-webgl','--no-sandbox']});
 for(const width of [390,1280]){
  const touch=width===390,errors=[];
  const page=await browser.newPage({viewport:{width,height:844},isMobile:touch,hasTouch:touch,deviceScaleFactor:1,reducedMotion:'reduce'});
  page.on('pageerror',e=>errors.push(e.message));
  const activate=target=>touch?target.tap():target.click();
  for(const [region,projection,rotation,w,h,minimum] of [
   ['Wrist','PA',-25,180,240,28],['Wrist','Lateral',-25,180,240,22],['Forearm','Lateral',45,300,400,26],
  ]){
   const research=process.env.FOREARM_REVIEW==='1'&&region==='Forearm';
   await page.goto(research?url+'/?forearmReview=1':url);
   await activate(page.getByRole('button',{name:'Radiography',exact:true}));
   const selection=page.locator('.exam-selection');
   await activate(selection.locator('.area-card').filter({has:page.getByText(region,{exact:true})}));
   await activate(selection.locator('.area-card').filter({has:page.getByText(projection,{exact:true})}));
   const workspace=page.getByTestId('regional-workspace');
   const room=page.getByTestId('room-3d-canvas');
   await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>0);
   await expectClosedCollimation(page);
   if(research){
    assert.ok(await page.getByText('Research only:',{exact:false}).first().isVisible());
    const bend=page.getByRole('slider',{name:'Elbow bend',exact:true});
    assert.equal(await bend.inputValue(),'90');
    const bentRoom=await room.evaluate(c=>c.toDataURL());
    if(process.env.ARM_SCREENSHOT)await room.screenshot({path:process.env.ARM_SCREENSHOT+'-'+width+'-bent-room.png'});
    await activate(page.getByRole('button',{name:'Tube’s-eye only',exact:true}));
    const bendCanvas=page.getByTestId('tube-eye-viewport').locator('canvas');
    await openCollimation(page,w-20,h-20);
    await activate(page.getByTestId('sim-expose'));
    await page.waitForFunction(()=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState==='exposed');
    assert.ok(Number(await bendCanvas.getAttribute('data-attenuating-pixels'))>100);
    assert.equal(await page.getByRole('button',{name:'Accept image',exact:true}).count(),0);
    const bentImage=await bendCanvas.evaluate(c=>c.toDataURL());
    if(process.env.ARM_SCREENSHOT)await bendCanvas.screenshot({path:process.env.ARM_SCREENSHOT+'-'+width+'-bent-xray.png'});
    await activate(page.getByRole('button',{name:'Repeat / reposition'}));
    await bend.fill('0');
    await activate(page.getByRole('button',{name:'Expose',exact:true}));
    await page.waitForFunction(()=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState==='exposed');
    assert.notEqual(await bendCanvas.evaluate(c=>c.toDataURL()),bentImage);
    await activate(page.getByRole('button',{name:'Repeat / reposition'}));
    await activate(page.getByRole('button',{name:'3D room',exact:true}));
    await room.waitFor();
    await page.waitForFunction(v=>document.querySelector('[data-testid="room-3d-canvas"]').toDataURL()!==v,bentRoom);
   }
   if(region==='Forearm'&&!research)assert.equal(await page.getByRole('slider',{name:'Elbow bend',exact:true}).count(),0);
   assert.equal(await workspace.getAttribute('data-distal-arm-support-mm'),'0.000');
   const initial=await room.evaluate(c=>c.toDataURL());
   await page.getByRole('slider',{name:'Rotation (°)',exact:true}).fill(String(rotation));
   await page.getByRole('slider',{name:'Vertical position (mm)',exact:true}).fill('100');
   if(region==='Wrist')await page.getByRole('slider',{name:'Regional joint flexion',exact:true}).fill('-35');
   assert.ok(Number(await workspace.getAttribute('data-distal-arm-support-mm'))>minimum);
   await page.waitForFunction(a=>document.querySelector('[data-testid="room-3d-canvas"]').toDataURL()!==a,initial);
   await activate(page.getByRole('button',{name:'Tube’s-eye only',exact:true}));
   const canvas=page.getByTestId('tube-eye-viewport').locator('canvas');
   await page.waitForFunction(()=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState==='positioning');
   assert.ok(Number(await canvas.getAttribute('data-anatomy-pixels'))>100);
   await openCollimation(page,w-20,h-20);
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
