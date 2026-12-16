import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {chromium,webkit} from 'playwright';
import {expectStarterCollimation,openCollimation} from './browser-collimation.mjs';

const host='127.0.0.1',port=process.env.BROWSER==='webkit'?4193:4192,url='http://'+host+':'+port;
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js',...(process.env.BUCKY_DEV==='1'?[]:['preview']),'--host',host,'--port',String(port),'--strictPort'],{stdio:'inherit'});
const onWebKit=process.env.BROWSER==='webkit';
const mode=onWebKit?'webkit':'chromium';
let browser;
try{
 let ready=false;
 for(let i=0;i<80;i++){try{if((await fetch(url)).ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,250));}
 assert.ok(ready,'Humerus preview did not start');
 browser=await (onWebKit?webkit.launch():chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-gpu','--disable-webgl','--no-sandbox']}));
 if(process.env.ARM_SCREENSHOTS)await mkdir(process.env.ARM_SCREENSHOTS,{recursive:true});
 for(const width of [390,1280]){
  const touch=width===390,errors=[];
  const page=await browser.newPage({viewport:{width,height:844},isMobile:touch,hasTouch:touch,deviceScaleFactor:1,reducedMotion:'reduce'});
  page.on('pageerror',e=>errors.push(e.message));
  const activate=target=>touch?target.tap():target.click();
  const room=page.getByTestId('room-3d-canvas'),workspace=page.getByTestId('regional-workspace');
  const support=async()=>Number(await workspace.getAttribute('data-upper-arm-support-mm'));
  for(const projection of ['AP','Lateral']){
   await page.goto(url);
   await activate(page.getByRole('button',{name:'Radiography',exact:true}));
   const exams=page.locator('.exam-selection');
   await activate(exams.locator('.area-card').filter({has:page.getByText('Humerus',{exact:true})}));
   await activate(exams.locator('.area-card').filter({has:page.getByText(projection,{exact:true})}));
   await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>0);
   assert.ok(await workspace.getAttribute('data-upper-arm-support-mm')!==null);
   await expectStarterCollimation(page);
   if(projection==='Lateral'){
    assert.ok(await support()>95,'The neutral lateral needs equipment clearance');
   }else{
    assert.equal(await support(),0,'Neutral AP has no collision and must not move');
    const before=await room.evaluate(c=>c.toDataURL());
    await page.getByRole('slider',{name:'Rotation (°)',exact:true}).fill('45');
    await page.getByRole('slider',{name:'Vertical position (mm)',exact:true}).fill('-100');
    assert.ok(await support()>50);
    await page.waitForFunction(a=>document.querySelector('[data-testid="room-3d-canvas"]').toDataURL()!==a,before);
   }
   const snap=async(locator,suffix)=>{
    if(process.env.ARM_SCREENSHOTS)await locator.screenshot({path:process.env.ARM_SCREENSHOTS+'/'+mode+'-'+width+'-'+projection+'-'+suffix+'.png'});
   };
   await snap(room,'room');
   await activate(page.getByRole('button',{name:'Tube’s-eye only',exact:true}));
   const eye=page.getByTestId('tube-eye-viewport').locator('canvas');
   await page.waitForFunction(()=>{
    const c=document.querySelector('[data-testid="tube-eye-viewport"] canvas');
    return c?.dataset.renderState==='positioning'&&Number(c.dataset.anatomyPixels)>100;
   });
   await snap(eye,'eye');
   await openCollimation(page,350,430);
   await activate(page.getByTestId('sim-expose'));
   await page.waitForFunction(()=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState==='exposed',null,{timeout:60000});
   assert.ok(Number(await eye.getAttribute('data-attenuating-pixels'))>1000);
   const pixels=await eye.evaluate(c=>{
    const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data,greys=new Set();
    for(let i=0;i<d.length;i+=4)greys.add(d[i]);
    return [c.width,c.height,greys.size];
   });
   assert.deepEqual(pixels.slice(0,2),[350,430]);
   assert.ok(pixels[2]>30);
   await snap(eye,'exposure');
   console.log(mode,width,projection,await support(),'mm shared correction; actual exposure passed');
  }
  assert.deepEqual(errors,[]);
  await page.close();
 }
}finally{
 await browser?.close();server.kill();
}
