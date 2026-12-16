import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {expectClosedCollimation,openCollimation} from './browser-collimation.mjs';

const url='http://127.0.0.1:4221',out=process.env.ANKLE_TABLE_EVIDENCE;
const local=process.env.ANKLE_TABLE_BASE_URL;
const server=local?null:spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4221','--strictPort','--bypass-lock'],{stdio:'inherit'});
let browser;
try{
 if(out)await mkdir(out,{recursive:true});
 let ready=false;
 for(let i=0;i<80&&!ready;i++){
  try{ready=(await fetch(local??url)).ok;}catch{}
  if(!ready)await new Promise(r=>setTimeout(r,250));
 }
 assert.ok(ready);
 browser=process.env.BROWSER==='webkit'?await webkit.launch():await chromium.launch({
  executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox'],
 });
 for(const width of [390,1280])for(const [projection,movement] of [['AP',1.863],['Mortise',1.118],['Lateral',.536]]){
  const touch=width===390;
  const page=await browser.newPage({viewport:{width,height:840},hasTouch:touch,isMobile:touch,deviceScaleFactor:1});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const action=target=>touch?target.tap():target.click();
  await page.goto(local??url);
  await action(page.getByRole('button',{name:'Radiography',exact:true}));
  const exams=page.locator('.exam-selection');
  await action(exams.locator('.area-card').filter({has:page.getByText('Ankle',{exact:true})}));
  await action(exams.locator('.area-card').filter({has:page.getByText(projection,{exact:true})}));
  const room=page.getByTestId('room-3d-canvas'),workspace=page.getByTestId('regional-workspace');
  await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>0);
  await expectClosedCollimation(page);
  assert.equal(await workspace.getAttribute('data-ankle-support-mm'),'0.000');
  await page.getByRole('slider',{name:'Regional joint flexion',exact:true}).fill('-35');
  await page.getByRole('slider',{name:'Rotation (°)',exact:true}).fill(projection==='Lateral'?'-30':'-45');
  if(projection==='Lateral')await page.getByRole('slider',{name:'Horizontal position (mm)',exact:true}).fill('-100');
  await page.getByRole('slider',{name:'Vertical position (mm)',exact:true}).fill('-100');
  assert.ok(Math.abs(Number(await workspace.getAttribute('data-ankle-support-mm'))-movement)<.002);
  await expectClosedCollimation(page);
  if(out)await room.screenshot({path:out+'/'+width+'-'+projection+'-room.png'});
  await action(page.getByRole('button',{name:'Tube’s-eye only',exact:true}));
  const wait=state=>page.waitForFunction(s=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState===s,state);
  await wait('positioning');
  await openCollimation(page);
  await action(page.getByTestId('sim-expose'));
  await wait('exposed');
  const eye=page.getByTestId('tube-eye-viewport').locator('canvas');
  const data=await eye.evaluate(c=>{
   const q=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
   return {width:c.width,height:c.height,visible:q.filter((v,i)=>i%4===0&&v>85).length};
  });
  assert.equal(data.width,180);
  assert.equal(data.height,240);
  assert.ok(data.visible>1000,'A deliberate misposition must still expose visible anatomy');
  if(out)await eye.screenshot({path:out+'/'+width+'-'+projection+'-exposure.png'});
  await action(page.getByRole('button',{name:'Start fresh manual attempt',exact:true}));
  await expectClosedCollimation(page);
  assert.equal(await workspace.getAttribute('data-ankle-support-mm'),'0.000');
  assert.deepEqual(errors,[]);
  console.log(width+'px ankle '+projection,{correctionMm:movement,detector:data});
  await page.close();
 }
}finally{await browser?.close();server?.kill();}
