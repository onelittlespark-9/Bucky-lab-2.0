import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {expectStarterCollimation,openCollimation} from './browser-collimation.mjs';

const before=process.env.ABDOMEN_LANDMARK_BASELINE;
assert.ok(before,'ABDOMEN_LANDMARK_BASELINE must be the exact prior production build');
const sites=[[4181,before],[4199,process.env.ABDOMEN_LANDMARK_DIST??'dist']];
const out=process.env.ABDOMEN_LANDMARK_EVIDENCE??'/tmp/abdomen-landmark-browser';
const servers=sites.map(([port,dir])=>spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',String(port),'--strictPort','--bypass-lock','--outDir',dir],{stdio:'inherit'}));
let browser;
try{
 await mkdir(out,{recursive:true});
 for(const [port] of sites){
  let ready=false;
  for(let i=0;i<100&&!ready;i++){try{ready=(await fetch('http://127.0.0.1:'+port)).ok}catch{}if(!ready)await new Promise(r=>setTimeout(r,250));}
  assert.ok(ready,'Preview not reachable '+port);
 }
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-webgl','--disable-gpu','--no-sandbox']});
 for(const width of [390,1280])for(const [region,name] of [['Abdomen','AP supine'],['Pelvis','AP']]){
  const output=[];
  for(const [port] of sites){
   const page=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:1,hasTouch:width===390,isMobile:width===390,reducedMotion:'reduce'});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto('http://127.0.0.1:'+port);
   await page.getByRole('button',{name:'Radiography',exact:true}).click();
   const exams=page.locator('.exam-selection');
   await exams.locator('.area-card').filter({has:page.getByText(region,{exact:true})}).click();
   await exams.locator('.area-card').filter({has:page.getByText(name,{exact:true})}).click();
   const room=page.getByTestId('room-3d-canvas');
   await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>100);
   await expectStarterCollimation(page);
   const roomCode=await room.evaluate(c=>c.toDataURL());
   await page.getByRole('button',{name:'Tube’s-eye only',exact:true}).click();
   const eye=page.getByTestId('tube-eye-viewport').locator('canvas');
   const wait=state=>page.waitForFunction(state=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState===state,state);
   await wait('positioning');
   const optical=await eye.evaluate(c=>c.toDataURL());
   const coverage=page.getByTestId('abdomen-landmark-coverage');
   assert.equal(await coverage.count(),0);
   if(port===4199&&region==='Abdomen'){
    const guide=page.getByRole('switch',{name:'Show recommended area of interest'});
    await guide.check();
    await expectStarterCollimation(page);
    assert.match(await coverage.innerText(),/collimators closed/);
    assert.match(await coverage.innerText(),/does not verify the pubic symphysis/);
    await openCollimation(page,280,344);
    const bladder=coverage.getByTestId('abdomen-coverage-urinary_bladder');
    const left=coverage.getByTestId('abdomen-coverage-kidney_left');
    assert.equal(await bladder.innerText(),'Bladder: partly outside the field.');
    assert.equal(await left.innerText(),'Left kidney: within the field.');
    await page.getByTestId('tube-eye-viewport').screenshot({path:`${out}/${width}-narrow.png`});
    await coverage.screenshot({path:`${out}/${width}-landmark-report.png`});
    await page.getByRole('slider',{name:/Vertical position/}).fill('-65');
    assert.match(await bladder.innerText(),/extends off the receptor/);
    await page.getByRole('slider',{name:/Vertical position/}).fill('0');
    await openCollimation(page,280,430);
    assert.equal(await bladder.innerText(),'Bladder: within the field.');
    await guide.uncheck();
    assert.equal(await coverage.count(),0);
   }
   await openCollimation(page);
   await page.getByTestId('sim-expose').click();
   await wait('exposed');
   output.push({roomCode,optical,xray:await eye.evaluate(c=>c.toDataURL())});
   if(port===4199&&region==='Abdomen'){
    await page.getByRole('button',{name:'Start fresh manual attempt',exact:true}).click();
    await expectStarterCollimation(page);
    await openCollimation(page,280,344);
    await page.getByTestId('sim-expose').click();
    await wait('exposed');
    assert.equal(await coverage.count(),0);
    await page.getByRole('textbox',{name:'Image evidence and rationale'}).fill('The lower boundary does not include the expected area.');
    await page.getByRole('region',{name:'Independent PLATECAANN review'}).getByRole('combobox').selectOption('Repeat with correction');
    await page.getByRole('button',{name:'Submit independent review',exact:true}).click();
    assert.match(await coverage.innerText(),/Bladder: partly outside the field/);
   }
   assert.deepEqual(errors,[]);
   await page.close();
  }
  assert.deepEqual(output[0],output[1],region+' ordinary room, tube eye and exposure must be byte-identical');
  console.log(width,region,'room, eye and normal exposure exact; abdomen guide checked in both review modes');
 }
}finally{await browser?.close();for(const s of servers)s.kill();}
