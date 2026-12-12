import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {closeCollimationForComparison,openCollimation} from './browser-collimation.mjs';
const prior=process.env.DENSITY_CONTEXT_BASELINE;
assert.ok(prior,'Set DENSITY_CONTEXT_BASELINE to the exact parent production build with its original v1 pack');
const sites=[[4181,prior],[4199,process.env.DENSITY_CONTEXT_DIST??'dist']];
const out=process.env.DENSITY_CONTEXT_EVIDENCE??'/tmp/density-context-browser';
const servers=sites.map(([port,dir])=>spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',String(port),'--strictPort','--bypass-lock','--outDir',dir],{stdio:'inherit'}));
const views=[['Abdomen','AP supine'],['Pelvis','AP'],['Lumbar spine','AP'],['Lumbar spine','Lateral'],['Thoracic spine','AP'],['Thoracic spine','Lateral'],['Cervical spine','AP'],['Cervical spine','Lateral erect'],['Chest','PA erect']];
let browser;
try{
 await mkdir(out,{recursive:true});
 for(const [port] of sites){
  let ready=false;
  for(let i=0;i<100&&!ready;i++){try{ready=(await fetch('http://127.0.0.1:'+port)).ok}catch{}if(!ready)await new Promise(r=>setTimeout(r,250));}
  assert.ok(ready,'Preview not reachable '+port);
 }
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-webgl','--disable-gpu','--no-sandbox']});
 for(const width of [390,1280])for(const [region,name] of views){
  const results=[];
  for(const [port] of sites){
   const page=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:1,hasTouch:width===390,isMobile:width===390,reducedMotion:'reduce'});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto('http://127.0.0.1:'+port);
   await page.getByRole('button',{name:'Radiography',exact:true}).click();
   const exams=page.locator('.exam-selection');
   await exams.locator('.area-card').filter({has:page.getByText(region,{exact:true})}).click();
   await exams.locator('.area-card').filter({has:page.getByText(name,{exact:true})}).click();
   const room=page.getByTestId('room-3d-canvas'),isDensity=region!=='Chest';
   const canvas=loc=>loc.evaluate(c=>c.toDataURL());
   await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>100);
   await closeCollimationForComparison(page);
   if(isDensity){
    assert.equal(await page.getByTestId('regional-workspace').getAttribute('data-room-context'),'same-source-exterior');
    const asset=port===4199?'/registered-room-context-v2/exterior.i16':'/registered-room-context/exterior.i16';
    assert.ok(await page.evaluate(asset=>performance.getEntriesByType('resource').some(x=>x.name.endsWith(asset)),asset));
    assert.ok(Number(await room.getAttribute('data-fitted-frame-padding-px'))>0);
   }
   const neutral=await canvas(room);
   if((region==='Lumbar spine'&&name==='AP')||region==='Abdomen')await room.screenshot({path:`${out}/${region.toLowerCase().replaceAll(' ','-')}-${width}-${port}.png`});
   if(isDensity){
    await page.getByRole('slider',{name:/Horizontal position/}).fill('24');
    await page.getByRole('slider',{name:/Rotation/}).fill('12');
    await page.waitForFunction(neutral=>document.querySelector('[data-testid="room-3d-canvas"]').toDataURL()!==neutral,neutral);
    const external=await canvas(room);
    await page.getByRole('button',{name:'Show internal anatomy',exact:true}).click();
    await page.waitForFunction(external=>document.querySelector('[data-testid="room-3d-canvas"]').toDataURL()!==external,external);
   }
   const internal=isDensity?await canvas(room):null;
   await page.getByRole('button',{name:'Tube’s-eye only',exact:true}).click();
   const eye=page.getByTestId('tube-eye-viewport').locator('canvas');
   const wait=state=>page.waitForFunction(state=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState===state,state);
   await wait('positioning');
   const preview=await canvas(eye);
   await openCollimation(page);
   await page.getByTestId('sim-expose').click();
   await wait('exposed');
   const image=await canvas(eye);
   if(region==='Pelvis'){
    await page.getByText('Positioning preview · no image assessment or practice credit',{exact:true}).waitFor();
    assert.equal(await page.getByRole('button',{name:'Accept image',exact:true}).count(),0);
   }
   results.push({neutral,internal,preview,image});
   assert.deepEqual(errors,[]);
   await page.close();
  }
  const [a,b]=results;
  if(region==='Chest')assert.equal(a.neutral,b.neutral);
  else assert.notEqual(a.neutral,b.neutral,region+' contextual exterior must correct its depth');
  for(const key of ['internal','preview','image'])assert.equal(a[key],b[key],region+' '+key+' must stay byte-exact');
  console.log(width,region,name,'contextual exterior compared; unchanged acquisition');
 }
}finally{await browser?.close();for(const server of servers)server.kill();}
