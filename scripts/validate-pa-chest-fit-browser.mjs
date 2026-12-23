import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {spawn} from 'node:child_process';
import {expectStarterCollimation} from './browser-collimation.mjs';
const port=4323,base=process.env.BUCKY_BASE_URL||'http://127.0.0.1:'+port;
const server=process.env.BUCKY_BASE_URL?null:spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',String(port),'--strictPort','--bypass-lock'],{stdio:'inherit'});
let browser;
try{
 for(let i=0;i<100;i++){try{if((await fetch(base)).ok)break}catch{}await new Promise(r=>setTimeout(r,250))}
 browser=process.env.BROWSER==='webkit'?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-webgl','--disable-gpu']});
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:900},hasTouch:width===390,isMobile:width===390,reducedMotion:'reduce'});const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto(base+'/?lang=en');
  await page.getByRole('button',{name:'Radiography',exact:true}).click();
  await page.locator('.area-card').filter({has:page.getByText('Chest',{exact:true})}).click();
  await page.locator('.area-card').filter({has:page.getByText('PA erect',{exact:true})}).click();
  await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>100,null,{timeout:45000});
  await expectStarterCollimation(page);
  const fit=page.getByRole('button',{name:'Fit PA chest collimation to guide'});
  assert.equal(await fit.count(),0);
  await page.getByRole('switch',{name:'Show recommended area of interest'}).check();
  await page.getByLabel('Language',{exact:true}).selectOption('pl');
  const polishFit=page.getByRole('button',{name:'Dopasuj kolimację klatki piersiowej PA do obrysu',exact:true});
  await polishFit.click();
  assert.equal(Number(await page.getByLabel('Szerokość pola kolimacji (mm)',{exact:true}).inputValue()),318);
  assert.equal(Number(await page.getByLabel('Wysokość pola kolimacji (mm)',{exact:true}).inputValue()),301);
  await page.getByLabel('Język',{exact:true}).selectOption('en');
  const measure=async(label)=>Number(await page.getByLabel(label,{exact:true}).inputValue());
  assert.equal(await measure('Collimation width (mm)'),318);
  assert.equal(await measure('Collimation height (mm)'),301);
  assert.equal(await measure('Horizontal centring (mm)'),0);
  assert.ok(Math.abs(await measure('Vertical centring (mm)')+22.5)<=.5);
  assert.match(await page.getByTestId('pa-chest-field-review').innerText(),/0.7 cm below|0.6 cm below/);
  await page.getByTestId('sim-expose').click();
  const canvas=page.getByLabel('Regional skeletal radiograph',{exact:true});await canvas.waitFor();
  const extent=await canvas.evaluate(c=>{const p=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let x0=c.width,x1=-1,y0=c.height,y1=-1;for(let i=0;i<c.width*c.height;i++){if(p[i*4]>20){const x=i%c.width,y=Math.floor(i/c.width);x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1)}}return [x0,x1,y0,y1]});
  assert.ok(extent[0]>=16&&extent[1]<334&&extent[2]>=42&&extent[3]<343);assert.ok(extent[3]>330);
  const captured=await canvas.evaluate(c=>c.toDataURL());
  await page.getByLabel('Language',{exact:true}).selectOption('pl');
  const polishCanvas=page.getByLabel('Symulowane zdjęcie RTG okolicy anatomicznej',{exact:true});
  assert.equal(await polishCanvas.evaluate(c=>c.toDataURL()),captured);
  await page.getByLabel('Język',{exact:true}).selectOption('en');
  assert.equal(await canvas.evaluate(c=>c.toDataURL()),captured);
  await page.getByRole('button',{name:'Repeat / reposition',exact:true}).click();
  await page.getByRole('slider',{name:'Horizontal position (mm)',exact:true}).fill('100');
  assert.ok(await fit.isDisabled());
  assert.deepEqual(errors,[]);await page.close();console.log(width,extent);
 }
}finally{await browser?.close();server?.kill()}
