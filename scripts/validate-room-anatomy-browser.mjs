import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions.ts';
import {registeredDensityRegion} from '../src/core/registered-density-regions.ts';

const base=process.env.BUCKY_BASE_URL??'http://127.0.0.1:4173';
const path=process.env.ROOM_EVIDENCE_PATH??'browser-artifacts/room-anatomy';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-webgl','--disable-gpu']});
try{
 await mkdir(path,{recursive:true});
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,deviceScaleFactor:2,isMobile:true});
 page.setDefaultTimeout(25000);
 for(const p of RADIOGRAPHIC_POSITIONS){
  if(process.env.ROOM_EXAM_FILTER&&!new RegExp(process.env.ROOM_EXAM_FILTER).test(p.id))continue;
  const errors=[],record=e=>errors.push(String(e));page.on('pageerror',record);
  await page.goto(base);
  await page.getByRole('button',{name:'Radiography',exact:true}).click();
  const exams=page.locator('.exam-selection');
  await exams.locator('.area-card').filter({has:page.getByText(p.region,{exact:true})}).click();
  await exams.locator('.area-card').filter({has:page.getByText(p.projection,{exact:true})}).click();
  const room=page.getByTestId('room-3d-canvas');
  await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>100);
  const sampling=await room.evaluate(c=>({
   width:c.width,height:c.height,layoutWidth:Math.min(720,c.parentElement.clientWidth),
   layoutHeight:Math.round(Math.max(280,Math.min(420,Math.min(720,c.parentElement.clientWidth)*.79)))
  }));
  assert.equal(sampling.width,2*sampling.layoutWidth,p.id+' should draw two depth samples per horizontal pixel');
  assert.equal(sampling.height,2*sampling.layoutHeight,p.id+' should draw two depth samples per vertical pixel');
  const density=registeredDensityRegion(p.region,p.projection);
  await room.screenshot({path:path+'/'+p.id+'-room.png'});
  const surface=await room.evaluate(el=>el.toDataURL());
  if(density){
   const workspace=page.getByTestId('regional-workspace');
   assert.equal(await workspace.getAttribute('data-room-context'),'same-source-exterior',p.id+' must load the registered context');
   assert.ok(Number(await room.getAttribute('data-fitted-frame-padding-px'))>0,p.id+' full surface should fit in the camera');
   if(p.id==='abdomen-ap-supine'){
    const bounds=await room.boundingBox();
    const x=bounds.x+bounds.width*.52,y=bounds.y+bounds.height*.52;
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.waitForFunction(width=>document.querySelector('[data-testid="room-3d-canvas"]').width===width,sampling.layoutWidth);
    await page.mouse.move(x-70,y+30,{steps:4});
    await page.mouse.up();
    await page.waitForFunction(width=>document.querySelector('[data-testid="room-3d-canvas"]').width===width,sampling.width);
    await page.waitForFunction(old=>document.querySelector('[data-testid="room-3d-canvas"]').toDataURL()!==old,surface);
    await room.screenshot({path:path+'/'+p.id+'-orbit.png'});
    await page.getByRole('button',{name:'Focus anatomy',exact:true}).click();
    await page.waitForFunction(old=>document.querySelector('[data-testid="room-3d-canvas"]').toDataURL()===old,surface);
   }
  }
  if(density||p.id==='elbow-ap'||p.id==='chest-pa-erect'){
   const appearance=page.locator('details').filter({has:page.getByText('Anatomy display',{exact:true})});
   if(!await appearance.evaluate(el=>el.open))await appearance.locator('summary').click();
   const label=page.getByRole('slider',{name:p.region==='Elbow'?'Elbow skin opacity':'Skin opacity',exact:true});
   assert.equal(await label.inputValue(),'0.45',p.id+' must show translucent skin initially');
   await appearance.getByRole('button',{name:'Show internal anatomy',exact:true}).click();
   assert.equal(await label.inputValue(),'0');
   await page.waitForFunction(old=>document.querySelector('[data-testid="room-3d-canvas"]').toDataURL()!==old,surface);
   await appearance.getByRole('button',{name:'Translucent skin',exact:true}).click();
   await page.waitForFunction(old=>document.querySelector('[data-testid="room-3d-canvas"]').toDataURL()===old,surface);
  }
  if(density){
   await page.getByRole('button',{name:'Tube’s-eye only',exact:true}).click();
   const canvas=page.getByTestId('tube-eye-viewport').locator('canvas');
   await page.waitForFunction(()=>Number(document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.anatomyPixels)>100);
   await canvas.screenshot({path:path+'/'+p.id+'-tube-eye.png'});
  }
  assert.deepEqual(errors,[],p.id);
  page.off('pageerror',record);
  console.log('PASS',p.id,density?'both views + exterior/internal toggle':'visible room anatomy');
 }
}finally{await browser.close()}
