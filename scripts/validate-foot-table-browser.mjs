import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
import {expectStarterCollimation,openCollimation} from './browser-collimation.mjs';

const url='http://127.0.0.1:4188';
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js',...(process.env.BUCKY_DEV==='1'?[]:['preview']),'--host','127.0.0.1','--port','4188','--strictPort'],{stdio:'inherit'});
let browser;
try{
 let ready=false;
 for(let i=0;i<80;i++){try{if((await fetch(url)).ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,250));}
 assert.ok(ready,'Foot preview did not start');
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-gpu','--disable-webgl','--no-sandbox']});
 for(const width of [390,1280]){
  const touch=width===390,errors=[];
  const page=await browser.newPage({viewport:{width,height:844},isMobile:touch,hasTouch:touch,deviceScaleFactor:1,reducedMotion:'reduce'});
  page.on('pageerror',e=>errors.push(e.message));
  const activate=target=>touch?target.tap():target.click();
  for(const projection of ['DP','Oblique','Lateral']){
   await page.goto(url);
   await activate(page.getByRole('button',{name:'Radiography',exact:true}));
   const selection=page.locator('.exam-selection');
   await activate(selection.locator('.area-card').filter({has:page.getByText('Foot',{exact:true})}));
   await activate(selection.locator('.area-card').filter({has:page.getByText(projection,{exact:true})}));
   const workspace=page.getByTestId('regional-workspace');
   const room=page.getByTestId('room-3d-canvas');
   await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>0);
   await expectStarterCollimation(page);
   const shift=()=>workspace.getAttribute('data-foot-support-mm');
   const previous=process.env.FOOT_BASELINE==='1';
   if(!previous)assert.ok(Math.abs(Number(await shift())- (projection==='Lateral'?-9.502:0))<.05);
   if(projection==='Lateral'){
    const initial=await room.evaluate(c=>c.toDataURL());
    await page.getByRole('slider',{name:'Rotation (°)',exact:true}).fill('25');
    if(!previous)assert.ok(Math.abs(Number(await shift())+80.399)<.05);
    await page.waitForFunction(a=>document.querySelector('[data-testid="room-3d-canvas"]').toDataURL()!==a,initial);
   }
   if(process.env.FOOT_SCREENSHOT)await room.screenshot({path:process.env.FOOT_SCREENSHOT+'-'+width+'-'+projection+'-room.png'});
   await activate(page.getByRole('button',{name:'Tube’s-eye only',exact:true}));
   const angle=page.getByRole('slider',{name:'Room tube angle',exact:true});
   if(!previous)assert.equal(await angle.inputValue(),projection==='DP'?'-10':'0');
   if(projection==='DP'&&!previous){
    assert.ok(await page.getByText('10° heelward',{exact:true}).isVisible());
    const aid=page.getByRole('switch',{name:'Show recommended area of interest'});
    await activate(aid);
    const mark=page.getByTestId('foot-dp-centring-guide');
    assert.ok(await mark.isVisible());
    const y=async()=>mark.evaluate(el=>Number.parseFloat(el.style.top));
    const heelY=await y();
    await angle.fill('0');
    await page.waitForFunction(value=>Number.parseFloat(document.querySelector('[data-testid="foot-dp-centring-guide"]').style.top)<value-2,heelY);
    await angle.fill('-10');
    assert.equal(await y(),heelY);
    await activate(aid);
   }
   const canvas=page.getByTestId('tube-eye-viewport').locator('canvas');
   await page.waitForFunction(()=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState==='positioning');
   assert.ok(Number(await canvas.getAttribute('data-anatomy-pixels'))>100);
   await openCollimation(page,220,projection==='DP'?280:260);
   await activate(page.getByTestId('sim-expose'));
   await page.waitForFunction(()=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState==='exposed');
   assert.ok(Number(await canvas.getAttribute('data-attenuating-pixels'))>100);
   const image=await canvas.evaluate(c=>{
    const values=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    const grey=new Set(values.filter((_,i)=>i%4===0));
    return [c.width,c.height,grey.size];
   });
   assert.deepEqual(image.slice(0,2),[240,300]);
   assert.ok(image[2]>30);
   if(process.env.FOOT_SCREENSHOT)await canvas.screenshot({path:process.env.FOOT_SCREENSHOT+'-'+width+'-'+projection+'-image.png'});
   if(projection==='DP'&&!previous){
    const angled=await canvas.evaluate(c=>c.toDataURL());
    await activate(page.getByRole('button',{name:'Repeat / reposition'}));
    await angle.fill('0');
    await activate(page.getByTestId('sim-expose'));
    await page.waitForFunction(()=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState==='exposed');
    assert.notEqual(await canvas.evaluate(c=>c.toDataURL()),angled);
   }
   console.log(width,projection,(await shift()??'baseline')+' mm shared correction; actual exposure passed');
  }
  assert.deepEqual(errors,[]);
  await page.close();
 }
}finally{
 await browser?.close();server.kill();
}
