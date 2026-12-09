import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
const caseIds=['knee-rotation','knee-angle','knee-centring','wrist-rotation','wrist-centring','ankle-rotation','ankle-centring'];
const target=process.env.POSITION_FIX_DIST??'dist',out=process.env.POSITION_FIX_EVIDENCE??'/tmp/position-fix-browser';
const server=process.env.POSITION_FIX_URL?null:spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4199','--strictPort','--bypass-lock','--outDir',target],{stdio:'inherit'});
const url=process.env.POSITION_FIX_URL??'http://127.0.0.1:4199';
let browser;
try{
 await mkdir(out,{recursive:true});
 let ready=false;for(let n=0;n<100&&!ready;n++){try{ready=(await fetch(url)).ok}catch{}if(!ready)await new Promise(r=>setTimeout(r,200));}
 assert.ok(ready);
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-gpu','--disable-webgl','--no-sandbox']});
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:900},hasTouch:width===390,isMobile:width===390,deviceScaleFactor:1,reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url);await page.getByRole('button',{name:'Learning',exact:true}).click();
  await page.getByRole('searchbox',{name:'Search learning topics'}).fill('Position Fix');
  await page.locator('[data-learning-area="position-fix"]').click();
  const select=page.getByLabel('Choose a positioning problem'),live=page.getByTestId('position-fix-live'),work=page.getByTestId('position-fix-worked');
  const image=l=>l.evaluate(c=>c.toDataURL());
  const dragLive=async(dx,dy)=>{
   await live.scrollIntoViewIfNeeded();
   const b=await live.boundingBox(),x=b.x+b.width*.55,y=b.y+b.height*.55;
   if(width===390){
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx,y:y+dy}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();
   }else{
    await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx,y+dy,{steps:3});await page.mouse.up();
   }
  };
  const hasFrame=(test,seq=0)=>page.waitForFunction(([test,seq])=>Number(document.querySelector('[data-testid="'+test+'"]')?.dataset.render)>seq,[test,seq]);
  for(const id of caseIds){
   await select.selectOption(id);await hasFrame('position-fix-live');
   const original=await image(live),old=Number(await live.getAttribute('data-render'));
   assert.equal(await page.getByTestId('position-fix-landmark').count(),0);
   await page.getByRole('button',{name:'Check my correction',exact:true}).click();
   await page.getByText(/Not yet near this model/).waitFor();
   await page.getByRole('button',{name:'Show worked correction',exact:true}).click();await hasFrame('position-fix-worked');
   assert.notEqual(await image(work),original);
   if(id.startsWith('knee-'))assert.equal(await page.getByTestId('position-fix-landmark').count(),4);
   if(id==='knee-centring'){
    const proof=page.getByTestId('position-fix-centring-distance');
    const liveFrame=page.locator('.position-fix-layout'),workedFrame=page.getByRole('region',{name:'Worked correction'});
    const cross=l=>l.locator('[aria-label="Exposure field centre"]');
    const dot=l=>l.locator('[aria-label="Model knee joint region"]');
    const measure=async()=>(await proof.innerText()).match(/\d+ mm/g)?.map(n=>parseInt(n));
    const offsets=await measure();
    assert.ok(offsets?.length===2&&offsets[0]>=70&&offsets[1]<=1);
    assert.equal(await cross(liveFrame).getAttribute('style'),await cross(workedFrame).getAttribute('style'));
    assert.notEqual(await dot(liveFrame).getAttribute('style'),await dot(workedFrame).getAttribute('style'));
    await page.getByText(/joint is below/).waitFor();
    await page.getByRole('button',{name:'Move cranially',exact:true}).click();
    await hasFrame('position-fix-live',old);
    assert.ok((await measure())[0]<offsets[0],'An upward whole-limb move must close the measured gap');
    const beforeDrag=Number(await live.getAttribute('data-render'));
    const beforeDistance=(await measure())[0];
    await dragLive(0,-34);await hasFrame('position-fix-live',beforeDrag);
    assert.ok((await measure())[0]<beforeDistance,'One-pointer upward drag must move the projected joint towards the cross');
    const beforeOvershoot=Number(await live.getAttribute('data-render'));
    const control=page.getByRole('slider',{name:'Cranial / caudal movement'});
    await control.fill('75');await hasFrame('position-fix-live',beforeOvershoot);
    await page.getByRole('button',{name:'Check my correction',exact:true}).click();
    await page.getByText(/joint is above/).waitFor();
    if(width===390) {
     await workedFrame.screenshot({path:out+'/knee-centring-worked-phone.png'});
    }
   }
   if(id==='wrist-centring'){
    const liveLandmarks=page.locator('.position-fix-layout').getByTestId('position-fix-landmark');
    const workedLandmarks=page.getByRole('region',{name:'Worked correction'}).getByTestId('position-fix-landmark');
    assert.equal(await liveLandmarks.count(),2);assert.equal(await workedLandmarks.count(),2);
    const mark=l=>l.locator('[aria-label="Model midcarpal region"]');
    const target=l=>l.locator('[aria-label="Exposure field centre"]');
    const liveWrap=page.locator('.position-fix-layout'),workedWrap=page.getByRole('region',{name:'Worked correction'});
    assert.equal(await target(liveWrap).getAttribute('style'),await target(workedWrap).getAttribute('style'));
    assert.notEqual(await mark(liveWrap).getAttribute('style'),await mark(workedWrap).getAttribute('style'));
    const distanceLabel=page.getByTestId('position-fix-centring-distance');
    const values=async()=> (await distanceLabel.innerText()).match(/\d+ mm/g)?.map(x=>parseInt(x));
    const d=await values();assert.ok(d?.length===2&&d[0]>55&&d[1]<12);
    if(width===390)await page.getByRole('region',{name:'Position Fix exercises'}).screenshot({path:out+'/wrist-centring-phone.png'});
    await page.getByRole('button',{name:'Move distally',exact:true}).click();
    await hasFrame('position-fix-live',old);
    assert.ok((await values())[0]<d[0],'Actual rendered target moves towards the cross');
   }
   if(id==='knee-rotation'&&width===390)await page.getByRole('region',{name:'Worked correction'}).screenshot({path:out+'/knee-worked.png'});
   const preWorked=Number(await live.getAttribute('data-render'));
   await page.getByRole('button',{name:'Try the worked setup',exact:true}).click();await hasFrame('position-fix-live',preWorked);
   assert.equal(await image(live),await image(work));
   await page.getByRole('button',{name:'Check my correction',exact:true}).click();
   await page.getByText(/Close to this model/).waitFor();
   const moved=Number(await live.getAttribute('data-render'));
   await page.getByRole('button',{name:'Reset error',exact:true}).click();await hasFrame('position-fix-live',moved);
   assert.equal(await image(live),original);
  }
  const old=Number(await live.getAttribute('data-render')),original=await image(live);
  await dragLive(-28,24);
  await hasFrame('position-fix-live',old);
  assert.notEqual(await image(live),original);
  const afterDrag=Number(await live.getAttribute('data-render'));
  const beam=page.getByRole('slider',{name:'Tube angle (top / bottom)'});
  await beam.press('ArrowRight');await hasFrame('position-fix-live',afterDrag);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.getByRole('button',{name:'Practise this examination in Radiography'}).click();
  await page.getByTestId('regional-workspace').waitFor();
  assert.equal(await page.getByTestId('sim-expose').isDisabled(),true,'Do not carry training adjustments or exposure into the simulator');
  assert.deepEqual(errors,[]);
  await page.close();console.log(width,caseIds.length,'live cases, corrections, keyboard, drag and fresh radiography verified');
 }
}finally{await browser?.close();server?.kill();}
