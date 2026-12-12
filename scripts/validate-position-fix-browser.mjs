import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {chromium,webkit} from 'playwright';
const isWebKit=process.env.BROWSER==='webkit';
const target=process.env.POSITION_FIX_DIST??'dist',out=process.env.POSITION_FIX_EVIDENCE??'/tmp/position-fix-browser';
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4199','--strictPort','--bypass-lock','--outDir',target],{stdio:'inherit'});
const url='http://127.0.0.1:4199';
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
  const hasFrame=(test,seq=0)=>page.waitForFunction(([test,seq])=>Number(document.querySelector('[data-testid="'+test+'"]')?.dataset.render)>seq,[test,seq]);
  for(const id of ['knee-rotation','knee-angle','wrist-rotation','wrist-centring','ankle-rotation','ankle-centring']){
   await select.selectOption(id);await hasFrame('position-fix-live');
   const original=await image(live),old=Number(await live.getAttribute('data-render'));
   assert.equal(await page.getByTestId('position-fix-landmark').count(),0);
   assert.equal(await page.getByTestId('position-fix-knee-gap').count(),0);
   assert.equal(await page.getByTestId('position-fix-gap-guides').count(),0);
   await page.getByRole('button',{name:'Check my correction',exact:true}).click();
   await page.getByText(/Not yet near this model/).waitFor();
   await page.getByRole('button',{name:'Show worked correction',exact:true}).click();await hasFrame('position-fix-worked');
   assert.notEqual(await image(work),original);
   if(id.startsWith('knee-')){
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
  await live.scrollIntoViewIfNeeded();
  const b=await live.boundingBox(),x=b.x+b.width*.55,y=b.y+b.height*.55;
  const old=Number(await live.getAttribute('data-render')),original=await image(live);
  if(width===390&&!isWebKit){
   const cdp=await page.context().newCDPSession(page);
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
   await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-28,y:y+24}]});
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();
  }else{
   await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x-28,y+24,{steps:3});await page.mouse.up();
  }
  await hasFrame('position-fix-live',old);
  assert.notEqual(await image(live),original);
  const afterDrag=Number(await live.getAttribute('data-render'));
  const beam=page.getByRole('slider',{name:'Tube angle (top / bottom)'});
  await beam.press('ArrowRight');await hasFrame('position-fix-live',afterDrag);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.getByRole('button',{name:'Practise this examination in Radiography'}).click();
  await page.getByTestId('regional-workspace').waitFor();
  assert.equal(await page.getByTestId('sim-expose').isDisabled(),true,'Do not carry training adjustments or exposure into the simulator');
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
   assert.equal(await page.getByLabel('Collimation width (mm)',{exact:true}).inputValue(),'0');
   assert.equal(await page.getByTestId('sim-expose').isDisabled(),true);
   await page.getByRole('slider',{name:'Rotation (°)',exact:true}).fill(String(rot));
   await page.getByRole('slider',{name:'Vertical position (mm)',exact:true}).fill(String(y));
   assert.equal(await room.getAttribute(roomAttr),expected);
   console.log(width,id,'lesson and room clearance correction match:',expected,'mm');
  }
  assert.deepEqual(errors,[]);
  await page.close();console.log(width,'six live cases, corrections, keyboard, drag and fresh radiography verified');
 }
}finally{await browser?.close();server.kill();}
