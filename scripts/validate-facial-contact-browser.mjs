import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {expectStarterCollimation,openCollimation} from './browser-collimation.mjs';

const url='http://127.0.0.1:4198',out=process.env.FACE_CONTACT_EVIDENCE??'/tmp/face-contact-browser';
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4198','--strictPort','--bypass-lock','--outDir',process.env.FACE_CONTACT_DIST??'dist'],{stdio:'inherit'});
let browser;
try{
 await mkdir(out,{recursive:true});
 let ready=false;
 for(let i=0;i<80&&!ready;i++){try{ready=(await fetch(url)).ok;}catch{}if(!ready)await new Promise(r=>setTimeout(r,250));}
 assert.ok(ready);
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-webgl','--disable-gpu']});
 for(const width of [390,1280])for(const [projection,id] of [['Occipito-mental','OM'],['Occipito-mental 30°','OM30']]){
  const page=await browser.newPage({viewport:{width,height:850},hasTouch:width===390,isMobile:width===390,deviceScaleFactor:1});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url);
  await page.getByRole('button',{name:'Radiography',exact:true}).click();
  const exams=page.locator('.exam-selection');
  await exams.locator('.area-card').filter({has:page.getByText('Facial bones',{exact:true})}).click();
  await exams.locator('.area-card').filter({has:page.getByText(projection,{exact:true})}).click();
  const view=page.getByTestId('room-3d-canvas');
  await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>0);
  await expectStarterCollimation(page);
  const guide=page.getByRole('switch',{name:'Show recommended area of interest'});
  const gap=page.getByRole('slider',{name:'Head clearance (mm)',exact:true});
  assert.equal(await gap.inputValue(),'8');
  await guide.check();
  const readout=page.getByTestId('facial-contact-guide');
  assert.match(await readout.innerText(),/nose 52\.4 mm; chin 8\.0 mm/);
  const capture=async i=>{
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   await view.screenshot({path:out+'/'+width+'-'+id+'-'+i+'.png'});
   return view.evaluate(c=>c.toDataURL());
  };
  const box=await view.boundingBox();
  await page.mouse.move(box.x+box.width*.22,box.y+box.height*.5);await page.mouse.down();
  await page.mouse.move(box.x+box.width*.22+116,box.y+box.height*.5,{steps:6});await page.mouse.up();
  const ordinary=await capture('nominal');
  await gap.fill('0');
  assert.match(await readout.innerText(),/nose 44\.7 mm; chin 0\.3 mm/);
  assert.notEqual(await capture('closest'),ordinary);
  await gap.fill('30');
  assert.match(await readout.innerText(),/nose 74\.4 mm; chin 30\.0 mm/);
  assert.notEqual(await capture('withdrawn'),ordinary);
  await expectStarterCollimation(page);
  await page.getByRole('button',{name:'Start fresh manual attempt',exact:true}).click();
  await expectStarterCollimation(page);
  assert.equal(await readout.count(),0);
  assert.equal(await gap.inputValue(),'8');
  await page.getByRole('button',{name:'Tube’s-eye only',exact:true}).click();
  const eye=page.getByTestId('tube-eye-viewport').locator('canvas');
  const wait=state=>page.waitForFunction(s=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState===s,state);
  await wait('positioning');
  await openCollimation(page);
  await page.getByTestId('sim-expose').click();await wait('exposed');
  const image=await eye.evaluate(c=>c.toDataURL());
  await page.getByRole('button',{name:'Position patient',exact:true}).click();
  await gap.fill('0');
  await wait('positioning');
  await page.getByTestId('sim-expose').click();await wait('exposed');
  assert.notEqual(await eye.evaluate(c=>c.toDataURL()),image);
  await page.getByRole('textbox',{name:'Image evidence and rationale'}).fill('The chin is close but the nose remains separated.');
  await page.getByRole('region',{name:'Independent PLATECAANN review'}).getByRole('combobox').selectOption('Repeat with correction');
  await page.getByRole('button',{name:'Submit independent review',exact:true}).click();
  assert.match(await page.getByTestId('facial-contact-review').innerText(),/nose 44\.7 mm; chin 0\.3 mm/);
  assert.deepEqual(errors,[]);
  console.log('PASS',width,id);
  await page.close();
 }
}finally{await browser?.close();server.kill();}
