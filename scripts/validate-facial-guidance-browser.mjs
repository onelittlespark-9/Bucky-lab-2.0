import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {expectStarterCollimation,openCollimation} from './browser-collimation.mjs';

const host='http://127.0.0.1:4195',output=process.env.FACE_GUIDE_EVIDENCE??'/tmp/face-guide';
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4195','--strictPort','--bypass-lock','--outDir',process.env.FACE_GUIDE_DIST??'dist'],{stdio:'inherit'});
let browser;
try{
 await mkdir(output,{recursive:true});
 let ready=false;
 for(let i=0;i<80&&!ready;i++){try{ready=(await fetch(host)).ok;}catch{}if(!ready)await new Promise(r=>setTimeout(r,250));}
 assert.ok(ready);
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-webgl','--disable-gpu']});
 for(const width of [390,1280]){
  for(const [view,name,y,direction] of [['Occipito-mental','OM',89.366,'up'],['Occipito-mental 30°','OM30',142.740,'down']]){
   const page=await browser.newPage({viewport:{width,height:850},isMobile:width===390,hasTouch:width===390,deviceScaleFactor:1});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(host);
   await page.getByRole('button',{name:'Radiography',exact:true}).click();
   const exams=page.locator('.exam-selection');
   await exams.locator('.area-card').filter({has:page.getByText('Facial bones',{exact:true})}).click();
   await exams.locator('.area-card').filter({has:page.getByText(view,{exact:true})}).click();
   await page.getByRole('button',{name:'Tube’s-eye only',exact:true}).click();
   const eye=page.getByTestId('tube-eye-viewport').locator('canvas');
   const wait=state=>page.waitForFunction(s=>{const c=document.querySelector('[data-testid="tube-eye-viewport"] canvas');return c?.dataset.renderState===s},state,{timeout:60000});
   await wait('positioning');await expectStarterCollimation(page);
   const guide=page.getByTestId('facial-centring-guide');
   const box=page.getByTestId('recommended-aoi');
   const actual=()=>guide.evaluate(e=>({x:Number.parseFloat(e.style.left)*1.8,y:Number.parseFloat(e.style.top)*2.4}));
   await page.getByRole('switch',{name:'Show recommended area of interest'}).check();
   await guide.waitFor();
   const initial=await actual();
   assert.ok(Math.abs(initial.y-y)<.2&&Math.abs(initial.x-90)<.2);
   const mid=await box.evaluate(e=>Number.parseFloat(e.style.top)*2.4+Number.parseFloat(e.style.height)*1.2);
   assert.ok(Math.abs(initial.y-mid)>10);
   await expectStarterCollimation(page);
   await page.getByTestId('registered-detector').screenshot({path:output+'/'+width+'-'+name+'.png'});
   await page.getByRole('slider',{name:'Head extension',exact:true}).fill('25');
   assert.ok((await actual()).y-initial.y>10);
   await page.getByRole('slider',{name:'Head extension',exact:true}).fill('45');
   await page.getByRole('slider',{name:/^Horizontal position/}).fill('100');
   await page.getByText('Part of the facial guide is outside the receptor.',{exact:false}).waitFor();
   assert.equal(await guide.count(),0);
   assert.match(await box.innerText(),/AOI EXTENDS OFF RECEPTOR/);
   await page.getByRole('button',{name:'Start fresh manual attempt',exact:true}).click();
   await expectStarterCollimation(page);
   assert.equal(await guide.count(),0);
   await openCollimation(page,150,40);
   await page.getByLabel('Vertical centring (mm)',{exact:true}).fill(String(Math.round(y-120)));
   await page.getByTestId('sim-expose').click();await wait('exposed');
   await page.getByLabel('Image evidence and rationale',{exact:true}).fill('The field is centred, but the aperture crops the upper and lower anatomy.');
   await page.getByRole('region',{name:'Independent PLATECAANN review'}).getByRole('combobox').selectOption('Repeat with correction');
   await page.getByRole('button',{name:'Submit independent review',exact:true}).click();
   const critique=page.getByTestId('manual-exposure-critique');
   const report=await critique.innerText();
   assert.match(report,/lower orbital rim midpoint: 0\.0 mm horizontal, -?0\.[34] mm vertical/);
   assert.match(report,/% of the teaching target rectangle captured/);
   assert.ok(Number(report.match(/([0-9.]+)% of the teaching target rectangle captured/)[1])<60);
   assert.equal(await guide.count(),0);
   assert.deepEqual(errors,[]);
   console.log('PASS',width,name,direction,initial,mid);
   await page.close();
  }
 }
}finally{await browser?.close();server.kill();}
