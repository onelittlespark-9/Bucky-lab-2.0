import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {spawn} from 'node:child_process';
import {expectClosedCollimation,expectStarterCollimation} from './browser-collimation.mjs';
const web=process.env.BROWSER==='webkit',port=4338,url=process.env.BUCKY_BASE_URL||'http://127.0.0.1:'+port;
const server=process.env.BUCKY_BASE_URL?null:spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',String(port),'--strictPort','--bypass-lock'],{stdio:'inherit'});
let browser;
try{
 for(let i=0;i<100;i++){try{if((await fetch(url)).ok)break}catch{}await new Promise(r=>setTimeout(r,250))}
 browser=web?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-webgl','--disable-gpu','--no-sandbox']});
 for(const width of [390,1280]){
  const phone=width===390,page=await browser.newPage({viewport:{width,height:900},isMobile:phone,hasTouch:phone,reducedMotion:'reduce'}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  const drag=async(locator,dx,dy)=>{
   await locator.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
   const b=await locator.boundingBox();assert.ok(b);
   const x=b.x+b.width/2,y=b.y+b.height/2;
   if(phone&&!web){
    const cdp=await page.context().newCDPSession(page);
    try{await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x,y}]});
     for(let i=1;i<=5;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{id:1,x:x+dx*i/5,y:y+dy*i/5}]});
     await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    }finally{await cdp.detach()}
   }else{await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx,y+dy,{steps:5});await page.mouse.up()}
  };
  const measure=async(label)=>Number(await page.getByLabel(label,{exact:true}).inputValue());
  const field=()=>Promise.all(['Horizontal centring (mm)','Vertical centring (mm)','Collimation width (mm)','Collimation height (mm)'].map(measure));
  for(const [region,projection] of [['Elbow','AP'],['Chest','PA erect']]){
   await page.goto(url+'/?lang=en');
   await page.getByRole('button',{name:'Radiography',exact:true}).click();
   await page.locator('.area-card').filter({has:page.getByText(region,{exact:true})}).click();
   await page.locator('.area-card').filter({has:page.getByText(projection,{exact:true})}).click();
   await page.getByRole('button',{name:'Tube’s-eye only',exact:true}).click();
   await page.waitForFunction(()=>Number(document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.anatomyPixels)>0);
   await expectStarterCollimation(page);
   const initial=await field();
   const expose=page.getByTestId('sim-expose');
   await expose.click();
   const canvas=page.getByTestId('tube-eye-viewport').locator('canvas');
   await page.waitForFunction(()=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState==='exposed');
   assert.ok(Number(await canvas.getAttribute('data-attenuating-pixels'))>0);
   await page.getByRole('button',{name:'Repeat / reposition',exact:true}).click();
   await page.getByRole('button',{name:'Manual exposure',exact:true}).click();
   await expectClosedCollimation(page);
   const overlay=page.getByTestId('collimation-overlay');
   await drag(overlay.locator('[data-collimation-grip="corner"]'),27,25);
   const opened=await field();
   assert.ok(opened[2]>0&&opened[3]>0,'Single-finger corner opens both jaws');assert.ok(await expose.isEnabled());
   const pad=page.getByTestId('patient-position-pad'),frame=await canvas.evaluate(c=>c.toDataURL());
   await drag(pad,24,-19);
   await page.waitForFunction(old=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.toDataURL()!==old,frame);
   assert.deepEqual(await field(),opened,'Patient pad does not move or resize light field');
   const coordinates=page.getByTestId('patient-position-tools').locator('output');
   assert.notEqual(await coordinates.innerText(),'0 / 0 mm');
   const pose=await coordinates.innerText();
   await drag(overlay.locator('[data-collimation-grip="centre"]'),-15,13);
   const panned=await field();
   assert.deepEqual(panned.slice(2),opened.slice(2));assert.notDeepEqual(panned.slice(0,2),opened.slice(0,2));
   assert.equal(await coordinates.innerText(),pose,'Light-field drag does not move patient');
   await drag(overlay.locator('[data-collimation-grip="top-left"]'),-14,-14);
   const resized=await field();
   assert.ok(resized[2]>panned[2]&&resized[3]>panned[3],'Opposite corner resizes both jaws');
   assert.equal(await coordinates.innerText(),pose);
   await page.getByLabel('Language',{exact:true}).selectOption('pl');
   assert.equal(await pad.getAttribute('aria-label'),'Przesuń anatomię');
   assert.equal(await coordinates.innerText(),pose);
   await page.getByLabel('Język',{exact:true}).selectOption('en');
   assert.deepEqual(await field(),resized,'Language switch preserves physical aperture');
   await page.getByRole('button',{name:'Preset exposure',exact:true}).click();
   await expectStarterCollimation(page);
   assert.deepEqual(await field(),initial);
   assert.equal(await coordinates.innerText(),'0 / 0 mm');
  }
  assert.deepEqual(errors,[]);await page.close();console.log(width,'automatic/manual exposure, independent patient and field gestures, Polish parity passed');
 }
}finally{await browser?.close();server?.kill()}
