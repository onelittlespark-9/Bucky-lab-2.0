import {expectStarterCollimation} from './browser-collimation.mjs';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {chromium,webkit} from 'playwright';
import {openCollimation} from './browser-collimation.mjs';
const isWebKit=process.env.BROWSER==='webkit';
const caseIds=['knee-rotation','knee-angle','knee-centring','wrist-rotation','wrist-centring','ankle-rotation','ankle-centring','foot-dp-angle','ankle-lateral-heel'];
const target=process.env.POSITION_FIX_DIST??'dist',out=process.env.POSITION_FIX_EVIDENCE??'/tmp/position-fix-browser';
const server=process.env.POSITION_FIX_URL?null:spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4199','--strictPort','--bypass-lock','--outDir',target],{stdio:'inherit'});
const url=process.env.POSITION_FIX_URL??'http://127.0.0.1:4199';
let browser;
try{
 await mkdir(out,{recursive:true});
 let ready=false;for(let n=0;n<100&&!ready;n++){try{ready=(await fetch(url)).ok}catch{}if(!ready)await new Promise(r=>setTimeout(r,200));}
 assert.ok(ready);
 browser=await (isWebKit?webkit:chromium).launch(isWebKit?{headless:true}:{headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-gpu','--disable-webgl','--no-sandbox']});
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:900},hasTouch:width===390,isMobile:width===390,deviceScaleFactor:1,reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url);await page.getByRole('button',{name:'Learning',exact:true}).click();
  await page.getByRole('searchbox',{name:'Search learning topics'}).fill('Position Fix');
  await page.locator('[data-learning-area="position-fix"]').click();
  const select=page.getByLabel('Choose a positioning problem'),live=page.getByTestId('position-fix-live'),work=page.getByTestId('position-fix-worked');
  const image=l=>l.evaluate(c=>c.toDataURL());
  const ankleOffset=page.getByTestId('position-fix-ankle-offset');
  const dragLive=async(dx,dy)=>{
   await live.scrollIntoViewIfNeeded();
   const b=await live.boundingBox(),x=b.x+b.width*.55,y=b.y+b.height*.55;
   if(width===390&&!isWebKit){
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
   assert.equal(await page.getByTestId('position-fix-ankle-guide').count(),0);
   assert.equal(await page.getByTestId('position-fix-knee-gap').count(),0);
   assert.equal(await page.getByTestId('position-fix-gap-guides').count(),0);
   assert.equal(await ankleOffset.count(),0);
   assert.equal(await page.getByTestId('position-fix-wrist-rotation').count(),0);
   await page.getByRole('button',{name:'Check my correction',exact:true}).click();
   await page.getByText(/Not yet near this model/).waitFor();
   await page.getByRole('button',{name:'Show worked correction',exact:true}).click();await hasFrame('position-fix-worked');
   assert.notEqual(await image(work),original);
   if(id==='knee-rotation'||id==='knee-angle'){
    const rotation=id==='knee-rotation',axis=rotation?'horizontal':'vertical';
    assert.equal(await page.getByTestId('position-fix-landmark').count(),4);
    const guides=page.getByTestId('position-fix-gap-guides');
    assert.deepEqual(await guides.evaluateAll(items=>items.map(x=>x.dataset.axis)),[axis,axis]);
    for(const guide of await guides.all()){
     for(const line of await guide.locator('line').all()){
      const parallel=rotation?'x':'y',other=rotation?'y':'x';
      assert.equal(await line.getAttribute(parallel+'1'),await line.getAttribute(parallel+'2'));
      assert.notEqual(await line.getAttribute(other+'1'),await line.getAttribute(other+'2'));
     }
    }
    const gap=page.getByTestId('position-fix-knee-gap');
    const values=async()=> (await gap.innerText()).match(/\d+\.\d mm/g)?.map(parseFloat);
    const before=await values();assert.deepEqual(before,rotation?[16,.6]:[11.6,.5]);
    const check=page.getByRole('button',{name:'Check my correction',exact:true});
    await page.getByRole('button',{name:rotation?'Turn medially':'Angle towards detector bottom',exact:true}).click();
    await page.getByText('Recalculating X-ray…',{exact:true}).waitFor();
    assert.ok(await check.isDisabled(),'Do not check controls against a stale image');
    assert.match(await gap.innerText(),/updating/);
    await hasFrame('position-fix-live',old);await check.waitFor();
    const wrong=await values();assert.ok(wrong?.[0]>before[0]&&wrong[1]===before[1]);
    const wrongSeq=Number(await live.getAttribute('data-render'));
    await page.getByRole('button',{name:'Reset error',exact:true}).click();await hasFrame('position-fix-live',wrongSeq);
    const resetSeq=Number(await live.getAttribute('data-render'));
    await page.getByRole('button',{name:rotation?'Turn laterally':'Angle towards detector top',exact:true}).click();
    await hasFrame('position-fix-live',resetSeq);
    const partial=await values();assert.ok(partial?.[0]<before[0]&&partial[1]===before[1]);
    console.log(width,id,'gap (mm) start/wrong/partial/worked',before[0],wrong[0],partial[0],before[1]);
   }else{
    assert.equal(await page.getByTestId('position-fix-knee-gap').count(),0);
    assert.equal(await page.getByTestId('position-fix-gap-guides').count(),0);
   }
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
   if(id==='wrist-rotation'){
    const markers=page.getByTestId('position-fix-landmark');
    const measure=page.getByTestId('position-fix-wrist-rotation');
    const values=async()=>(await measure.innerText()).match(/\d+\.\d mm/g)?.map(parseFloat);
    assert.deepEqual(await values(),[12.9,3.7]);
    assert.equal(await markers.count(),4);
    const change=async(name,v)=>{
     const seq=Number(await live.getAttribute('data-render'));
     await page.getByRole('slider',{name,exact:true}).fill(String(v));
     await hasFrame('position-fix-live',seq);
    };
    await change('Medial / lateral rotation',-23);
    assert.ok((await values())[0]>12.9);
    await change('Medial / lateral rotation',-9);
    assert.ok((await values())[0]<12.9&&(await values())[0]>3.7);
    await change('Side-to-side centring',75);
    assert.match(await measure.innerText(),/not available now/);
    assert.equal(await markers.count(),2,'Show worked markers but not a clipped live pair');
    await change('Side-to-side centring',0);
    await change('Medial / lateral rotation',-19);
    assert.deepEqual(await values(),[12.9,3.7]);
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
   if(id==='ankle-rotation'){
    const readout=page.getByTestId('position-fix-ankle-overlap');
    const guide=page.getByTestId('position-fix-ankle-guide');
    const values=async()=> (await readout.innerText()).match(/\d+\.\d mm/g)?.map(parseFloat);
    const before=await values();
    assert.deepEqual(before,[10.6,5.2]);assert.equal(await guide.count(),2);
    const box=guide.first().locator('line');
    const bar=async()=> Number(await box.getAttribute('x2'))-Number(await box.getAttribute('x1'));
    const first=await bar();
    await page.getByRole('button',{name:'Turn laterally',exact:true}).click();
    assert.match(await readout.innerText(),/updating/);
    assert.equal(await guide.count(),1,'Never show a new hint on stale data');
    await hasFrame('position-fix-live',old);assert.ok((await values())[0]>before[0]);assert.ok((await bar())>first);
    const wrong=Number(await live.getAttribute('data-render'));
    await page.getByRole('button',{name:'Reset error',exact:true}).click();await hasFrame('position-fix-live',wrong);
    const reset=Number(await live.getAttribute('data-render'));
    await page.getByRole('button',{name:'Turn medially',exact:true}).click();await hasFrame('position-fix-live',reset);
    assert.ok((await values())[0]<before[0]);assert.ok((await bar())<first);
    if(width===390)await page.getByRole('region',{name:'Position Fix exercises'}).screenshot({path:out+'/ankle-rotation-phone.png'});
    const medial=Number(await live.getAttribute('data-render'));
    await page.getByRole('slider',{name:'Side-to-side centring'}).fill('75');await hasFrame('position-fix-live',medial);
    assert.match(await readout.innerText(),/not in view now/);
    assert.equal(await guide.count(),1,'A clipped live view must hide its overlap bar');
   }else assert.equal(await page.getByTestId('position-fix-ankle-overlap').count(),0);
   if(id==='ankle-rotation')assert.equal(await page.getByTestId('position-fix-landmark').count(),0);
   if(id==='ankle-centring'){
    const liveWrap=page.locator('.position-fix-layout'),workedWrap=page.getByRole('region',{name:'Worked correction'});
    const mark=l=>l.locator('[aria-label="Model talus bounds centre"]');
    const target=l=>l.locator('[aria-label="Exposure field centre"]');
    assert.equal(await target(liveWrap).getAttribute('style'),await target(workedWrap).getAttribute('style'));
    assert.notEqual(await mark(liveWrap).getAttribute('style'),await mark(workedWrap).getAttribute('style'));
    const values=async()=>(await ankleOffset.innerText()).match(/\d+ mm/g)?.map(x=>parseInt(x));
    const d=await values();assert.ok(d?.length===2&&d[0]>55&&d[1]===0);
    assert.match(await ankleOffset.locator('strong').first().innerText(),/to the right/);
    if(width===390)await page.getByRole('region',{name:'Position Fix exercises'}).screenshot({path:out+'/ankle-centring-phone.png'});
    await page.getByRole('button',{name:'Move anatomy left',exact:true}).click();
    await hasFrame('position-fix-live',old);
    assert.ok((await values())[0]<d[0],'Moving towards the cross should reduce the horizontal offset');
    const preOver=Number(await live.getAttribute('data-render'));
    await page.getByRole('slider',{name:'Side-to-side centring'}).fill('-62');
    await hasFrame('position-fix-live',preOver);
    assert.match(await ankleOffset.locator('strong').first().innerText(),/to the left/);
   }
   if(id==='foot-dp-angle'){
    const spot=page.getByTestId('position-fix-landmark');
    const rows=()=>spot.evaluateAll(items=>items.map(el=>parseFloat(el.style.top)));
    assert.equal(await spot.count(),2);
    const [start,worked]=await rows();assert.ok(worked-start>2);
    const step=async(label)=>{const seq=Number(await live.getAttribute('data-render'));
     await page.getByRole('button',{name:label,exact:true}).click();await hasFrame('position-fix-live',seq);};
    await step('Angle towards toes');assert.ok((await rows())[0]<start);
    await step('Reset error');
    const seq=Number(await live.getAttribute('data-render'));
    await page.getByRole('slider',{name:'Toes / heel movement',exact:true}).fill(String(Math.trunc((start-worked)*3)));
    await hasFrame('position-fix-live',seq);
    assert.ok(Math.abs((await rows())[0]-worked)<.06);
    assert.notEqual(await image(live),await image(work),'Matching detector location does not match the projection');
    await step('Reset error');
    await step('Angle towards heel');assert.ok((await rows())[0]>start);
    if(width===390)await page.getByRole('region',{name:'Worked correction'}).screenshot({path:out+'/foot-dp-worked.png'});
   }
   if(id==='ankle-lateral-heel'){
    const liveCoverage=page.getByTestId('position-fix-ankle-live-coverage'),workedCoverage=page.getByTestId('position-fix-ankle-worked-coverage');
    const distances=async()=> (await liveCoverage.innerText()).match(/\d+ mm beyond/g)?.map(x=>parseInt(x));
    const before=await distances();
    assert.ok(before?.length===2&&before.every(x=>x>=25));
    assert.equal(await workedCoverage.getByText('within field',{exact:false}).count(),2);
    await page.getByRole('button',{name:'Move caudally',exact:true}).click();await hasFrame('position-fix-live',old);
    assert.ok((await distances()).every((x,i)=>x>before[i]));
    const after=Number(await live.getAttribute('data-render'));
    await page.getByRole('button',{name:'Move cranially',exact:true}).click();await hasFrame('position-fix-live',after);
    if(width===390)await page.getByRole('region',{name:'Position Fix exercises'}).screenshot({path:out+'/ankle-heel-phone.png'});
   }
   if(id==='knee-rotation'&&width===390)await page.getByRole('region',{name:'Worked correction'}).screenshot({path:out+'/knee-worked.png'});
   // The original error is a separately reconstructed fixed baseline, not
   // a reset, and must never mutate the current pose or expose the worked answer.
   const sliders=page.locator('.position-fix-controls input');
   const controls=()=>sliders.evaluateAll(es=>es.map(e=>e.value));
   const current=await image(live),settings=await controls();
   await page.getByTestId('position-fix-original-view').click();
   await page.waitForFunction(()=>Number(document.querySelector('[data-testid="position-fix-live"]')?.dataset.render)>0);
   assert.equal(await image(live),original);
   assert.deepEqual(await controls(),settings);
   assert.ok(await page.getByRole('button',{name:'Check my correction',exact:true}).isDisabled());
   assert.equal(await page.locator('.position-fix-layout [data-testid="position-fix-landmark"]').count(),0);
   await page.getByTestId('position-fix-current-view').click();
   assert.equal(await image(live),current);
   assert.deepEqual(await controls(),settings);
   const preWorked=Number(await live.getAttribute('data-render'));
   await page.getByRole('button',{name:'Try the worked setup',exact:true}).click();await hasFrame('position-fix-live',preWorked);
   assert.equal(await image(live),await image(work));
   await page.getByRole('button',{name:'Check my correction',exact:true}).click();
   await page.getByText(/Close to this model/).waitFor();
   const moved=Number(await live.getAttribute('data-render'));
   await page.getByRole('button',{name:'Reset error',exact:true}).click();await hasFrame('position-fix-live',moved);
   assert.equal(await image(live),original);
  }
  // The direct gesture modes change only the selected physical control.
  for(const [id,mode,dx,dy,index] of [['knee-rotation','rotate',-.20,.08,0],['knee-angle','tilt',.08,-.20,3],['wrist-rotation','rotate',.20,.06,0],['ankle-rotation','rotate',.20,.06,0],['foot-dp-angle','tilt',.07,.20,3]]){
   await select.selectOption(id);await hasFrame('position-fix-live');
   const inputs=page.locator('.position-fix-controls input');
   const values=()=>inputs.evaluateAll(es=>es.map(e=>Number(e.value)));
   const initial=await values(),first=await image(live),seq=Number(await live.getAttribute('data-render'));
   await page.getByTestId('position-fix-mode-'+mode).click();
   assert.equal(await page.getByTestId('position-fix-mode-'+mode).getAttribute('aria-pressed'),'true');
   const b=await live.boundingBox();await dragLive(b.width*dx,b.height*dy);
   await hasFrame('position-fix-live',seq);
   const moved=await values();
   assert.notEqual(moved[index],initial[index]);
   assert.deepEqual(moved.filter((_,i)=>i!==index),initial.filter((_,i)=>i!==index));
   assert.notEqual(await image(live),first,'Physical gesture must reproject the anatomy');
   const result=await image(live),prev=Number(await live.getAttribute('data-render'));
   await page.getByTestId('position-fix-original-view').click();await hasFrame('position-fix-live',prev);
   assert.equal(await image(live),first);
   assert.equal(await live.getAttribute('class'),'');
   const box=await live.boundingBox();await dragLive(box.width*.08,box.height*.08);
   assert.deepEqual(await values(),moved,'Original view is read-only');
   await page.getByTestId('position-fix-current-view').click();assert.equal(await image(live),result);
   await page.getByRole('button',{name:'Show worked correction',exact:true}).click();
   await hasFrame('position-fix-worked');
   if(id==='knee-rotation'&&width===390)await page.locator('.position-fix-layout').screenshot({path:out+'/direct-rotation-phone.png'});
   console.log(width,id,mode,'changed only',initial[index],'→',moved[index],'original/current preserved');
  }
  await select.selectOption('ankle-lateral-heel');await hasFrame('position-fix-live');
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
  await expectStarterCollimation(page);
  assert.equal(await page.locator('canvas[data-render-state=exposed]').count(),0,'Do not carry the training exposure into the simulator');
  const acquisitions=[];
  for(const view of ['AP','Mortise']){
   await page.goto(url);
   await page.getByRole('button',{name:'Radiography',exact:true}).click();
   const selection=page.locator('.exam-selection');
   await selection.locator('.area-card').filter({has:page.getByText('Ankle',{exact:true})}).click();
   await selection.locator('.area-card').filter({has:page.getByText(view,{exact:true})}).click();
   await page.waitForFunction(()=>document.querySelector('[data-testid="regional-workspace"]')?.dataset.anatomyState==='ready');
   await page.getByRole('button',{name:'Tube’s-eye only',exact:true}).click();
   await openCollimation(page,160,204);
   await page.getByTestId('sim-expose').click();
   const detector=page.getByTestId('tube-eye-viewport').locator('canvas');
   await page.waitForFunction(()=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState==='exposed');
   assert.ok(Number(await detector.getAttribute('data-attenuating-pixels'))>2000);
   assert.deepEqual(await detector.evaluate(c=>[c.width,c.height]),[180,240]);
   assert.equal(await page.getByTestId('position-fix-ankle-guide').count(),0);
   acquisitions.push(await image(detector));
   if(width===390)await detector.screenshot({path:out+'/ankle-'+view+'-exposure.png'});
  }
  assert.notEqual(...acquisitions,'AP and mortise must render distinct acquired images');
  for(const [id,rot,a,y,roomAttr,expected] of [
   ['knee-rotation',30,-75,-75,'data-knee-support-mm','5.171'],
   ['wrist-centring',-32,-75,75,'data-distal-arm-support-mm','19.746'],
  ]){
   await page.goto(url);await page.getByRole('button',{name:'Learning',exact:true}).click();
   await page.getByRole('searchbox',{name:'Search learning topics'}).fill('Position Fix');
   await page.locator('[data-learning-area="position-fix"]').click();
   await select.selectOption(id);await hasFrame('position-fix-live');
   const baseline=await image(live);
   assert.equal(await live.getAttribute('data-table-support-mm'),'0.000');
   let seq=Number(await live.getAttribute('data-render'));
   await page.getByRole('slider',{name:'Medial / lateral rotation',exact:true}).fill(String(rot));
   await hasFrame('position-fix-live',seq);
   seq=Number(await live.getAttribute('data-render'));
   await page.getByRole('slider',{name:id==='wrist-centring'?'Proximal / distal movement':'Cranial / caudal movement',exact:true}).fill(String(a));
   await hasFrame('position-fix-live',seq);
   assert.notEqual(await image(live),baseline);
   assert.equal(await live.getAttribute('data-table-support-mm'),expected);
   await page.getByRole('button',{name:'Show worked correction',exact:true}).click();await hasFrame('position-fix-worked');
   assert.ok(await page.getByTestId('position-fix-landmark').count()>=2);
   assert.equal(await work.getAttribute('data-table-support-mm'),'0.000');
   await page.getByRole('button',{name:'Practise this examination in Radiography'}).click();
   const room=page.getByTestId('regional-workspace');
   await page.waitForFunction(()=>document.querySelector('[data-testid="regional-workspace"]')?.dataset.anatomyState==='ready');
   assert.equal(await room.getAttribute(roomAttr),'0.000');
   await expectStarterCollimation(page);
   await page.getByRole('slider',{name:'Rotation (°)',exact:true}).fill(String(rot));
   await page.getByRole('slider',{name:'Vertical position (mm)',exact:true}).fill(String(y));
   assert.equal(await room.getAttribute(roomAttr),expected);
   console.log(width,id,'lesson and room clearance correction match:',expected,'mm');
  }
  assert.deepEqual(errors,[]);
  await page.close();console.log(width,caseIds.length,'live cases, corrections, keyboard, drag and fresh radiography verified');
 }
}finally{await browser?.close();server?.kill();}
