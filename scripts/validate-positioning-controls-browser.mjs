import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {spawn} from 'node:child_process';
import {expectClosedCollimation,expectStarterCollimation} from './browser-collimation.mjs';
const web=process.env.BROWSER==='webkit',port=4338,url=process.env.BUCKY_BASE_URL||'http://127.0.0.1:'+port;
const server=process.env.BUCKY_BASE_URL?null:spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',String(port),'--strictPort','--bypass-lock'],{stdio:'inherit'});
let browser;
try{
 for(let i=0;i<100;i++){try{if((await fetch(url)).ok)break}catch{}await new Promise(r=>setTimeout(r,250))}
 browser=web?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-webgl','--disable-gpu','--no-sandbox']});
 for(const width of [390,1280]){
  const phone=width===390,page=await browser.newPage({viewport:{width,height:900},isMobile:phone,hasTouch:phone,reducedMotion:'reduce'}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  const drag=async(locator,dx,dy)=>{
   await locator.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
   const b=await locator.boundingBox();assert.ok(b);
   const x=b.x+b.width/2,y=b.y+b.height/2;
   if(phone&&!web){
    const cdp=await page.context().newCDPSession(page);
    try{await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x,y}]});
     for(let i=1;i<=5;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{id:1,x:x+dx*i/5,y:y+dy*i/5}]});
     await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    }finally{await cdp.detach()}
   }else{await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx,y+dy,{steps:5});await page.mouse.up()}
  };
  const measure=async(label)=>Number(await page.getByLabel(label,{exact:true}).inputValue());
  const field=()=>Promise.all(['Horizontal centring (mm)','Vertical centring (mm)','Collimation width (mm)','Collimation height (mm)'].map(measure));
  for(const [region,projection] of [['Elbow','AP'],['Chest','PA erect']]){
   await page.goto(url+'/?lang=en');
   await page.getByRole('button',{name:'Radiography',exact:true}).click();
   await page.locator('.area-card').filter({has:page.getByText(region,{exact:true})}).click();
   await page.locator('.area-card').filter({has:page.getByText(projection,{exact:true})}).click();
   await page.getByRole('button',{name:'Tube’s-eye only',exact:true}).click();
   await page.waitForFunction(()=>Number(document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.anatomyPixels)>0);
   await expectStarterCollimation(page);
   const initial=await field();
   const expose=page.getByTestId('sim-expose');
   await expose.click();
   const canvas=page.getByTestId('tube-eye-viewport').locator('canvas');
   await page.waitForFunction(()=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState==='exposed');
   assert.ok(Number(await canvas.getAttribute('data-attenuating-pixels'))>0);
   await page.getByRole('button',{name:'Repeat / reposition',exact:true}).click();
   await page.getByRole('button',{name:'Manual exposure',exact:true}).click();
   await expectClosedCollimation(page);
   // The preset exposure is assistance: require an explicitly fresh manual attempt.
   await page.getByRole('button',{name:'Start fresh manual attempt',exact:true}).click();
   await expectClosedCollimation(page);
   const overlay=page.getByTestId('collimation-overlay');
   await drag(overlay.locator('[data-collimation-grip="corner"]'),27,25);
   const opened=await field();
   assert.ok(opened[2]>0&&opened[3]>0,'Single-finger corner opens both jaws');assert.ok(await expose.isEnabled());
   const pad=page.getByTestId('patient-position-pad'),frame=await canvas.evaluate(c=>c.toDataURL());
   await drag(pad,24,-19);
   await page.waitForFunction(old=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.toDataURL()!==old,frame);
   assert.deepEqual(await field(),opened,'Patient pad does not move or resize light field');
   const coordinates=page.getByTestId('patient-position-tools').locator('output');
   assert.notEqual(await coordinates.innerText(),'0 / 0 mm');
   const pose=await coordinates.innerText();
   await drag(overlay.locator('[data-collimation-grip="centre"]'),-15,13);
   const panned=await field();
   assert.deepEqual(panned.slice(2),opened.slice(2));assert.notDeepEqual(panned.slice(0,2),opened.slice(0,2));
   assert.equal(await coordinates.innerText(),pose,'Light-field drag does not move patient');
   await drag(overlay.locator('[data-collimation-grip="top-left"]'),-14,-14);
   const resized=await field();
   assert.ok(resized[2]>panned[2]&&resized[3]>panned[3],'Opposite corner resizes both jaws');
   assert.equal(await coordinates.innerText(),pose);
   await page.getByLabel('Language',{exact:true}).selectOption('pl');
   assert.equal(await pad.getAttribute('aria-label'),'Przesuń anatomię');
   assert.equal(await coordinates.innerText(),pose);
   await page.getByLabel('Język',{exact:true}).selectOption('en');
   assert.deepEqual(await field(),resized,'Language switch preserves physical aperture');
   // Tap alternative and independent review, with no advice before submission.
   const beforeTap=await coordinates.innerText();
   await page.getByRole('button',{name:'Move anatomy right',exact:true}).click();
   assert.notEqual(await coordinates.innerText(),beforeTap);
   assert.deepEqual(await field(),resized);
   const correctionPose=await coordinates.innerText();
   await expose.click();
   await page.waitForFunction(()=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState==='exposed');
   assert.equal(await page.getByTestId('directional-correction').count(),0);
   await page.getByLabel('Image evidence and rationale').fill('Review the captured field and alignment');
   await page.getByLabel('Acquisition decision').selectOption({label:'Repeat with correction'});
   await page.getByRole('button',{name:'Submit independent review',exact:true}).click();
   const advice=page.getByTestId('directional-correction');
   assert.ok(await advice.isVisible());
   assert.ok(await advice.locator('[data-kind]').count()>0,'Narrow or displaced field has actionable directions');
   await page.getByLabel('Language',{exact:true}).selectOption('pl');
   assert.ok(await advice.getByText('Popraw pozycjonowanie',{exact:true}).isVisible());
   await page.getByLabel('Język',{exact:true}).selectOption('en');
   await page.getByRole('button',{name:'Repeat / reposition',exact:true}).click();
   assert.equal(await coordinates.innerText(),correctionPose);
   assert.deepEqual(await field(),resized);
   assert.ok(await advice.getByText('Previous exposure correction',{exact:true}).isVisible());
   await page.getByRole('button',{name:'Move anatomy left',exact:true}).click();
   assert.ok(await advice.getByText('Previous exposure correction',{exact:true}).isVisible());
   await expose.click();
   assert.equal(await advice.count(),0,'Prior advice never reveals the answer for the next image');
   await page.getByRole('button',{name:'Repeat / reposition',exact:true}).click();
   // Deliberate off-receptor target: follow the cue and check the next acquisition.
   await page.getByLabel('Technique SID').fill(region==='Chest'?'180':'110');
   await page.getByLabel('Horizontal centring (mm)',{exact:true}).fill('0');
   await page.getByLabel('Vertical centring (mm)',{exact:true}).fill('0');
   for(const axis of ['width','height']){
    const control=page.getByLabel('Collimation '+axis+' (mm)',{exact:true});
    await control.fill(await control.getAttribute('max'));
   }
   const fixedField=await field();
   const posX=page.getByRole('slider',{name:region==='Chest'?'Horizontal position (mm)':/Patient horizontal translation/});
   const posY=page.getByRole('slider',{name:region==='Chest'?'Vertical position (mm)':/Patient vertical translation/});
   if(!(await posX.isVisible()))await page.getByText('Positioning adjustments',{exact:true}).click();
   // The two models' positive vertical state has opposite screen signs.
   for(const sign of [1,-1]){
    await posX.fill(String(85*sign));await posY.fill(String((region==='Chest'&&sign===-1?100:85)*sign));
    const review=async()=>{
     await expose.click();
     assert.equal(await advice.count(),0);
     await page.getByLabel('Image evidence and rationale').fill('Review off-receptor coverage');
     await page.getByLabel('Acquisition decision').selectOption({label:'Repeat with correction'});
     await page.getByRole('button',{name:'Submit independent review',exact:true}).click();
     return await canvas.evaluate(c=>c.toDataURL());
    };
    const beforeImage=await review();
    const hd=sign===1?'left':'right',vd=(region==='Chest')===(sign===1)?'down':'up';
    const cue=d=>advice.locator('[data-kind="patient"][data-direction="'+d+'"]');
    const beforeH=Number(await cue(hd).getAttribute('data-offset-mm')),beforeV=Number(await cue(vd).getAttribute('data-offset-mm'));
    assert.ok(beforeH>10&&beforeV>10,'Off-receptor target needs translation in both axes');
    if(sign===1){
     await page.getByLabel('Language',{exact:true}).selectOption('pl');
     assert.match(await cue(hd).innerText(),/W lewo/);
     assert.match(await cue(vd).innerText(),region==='Chest'?/W dół/:/W górę/);
     await page.getByLabel('Język',{exact:true}).selectOption('en');
    }
    await page.getByRole('button',{name:'Repeat / reposition',exact:true}).click();
    for(const d of [hd,vd])for(let i=0;i<2;i++)await page.getByRole('button',{name:'Move anatomy '+d,exact:true}).click();
    assert.deepEqual(await field(),fixedField);
    assert.equal(Number(await cue(hd).getAttribute('data-offset-mm')),beforeH,'Prior feedback stays frozen while correcting');
    const correctedImage=await review();
    assert.notEqual(correctedImage,beforeImage);
    assert.ok(Number(await cue(hd).getAttribute('data-offset-mm'))<beforeH,'Following the horizontal direction reduces projected error');
    assert.ok(Number(await cue(vd).getAttribute('data-offset-mm'))<beforeV,'Following the vertical direction reduces projected error');
    console.log(width,region,sign,'correction offsets',beforeH,beforeV,'reduced to',await cue(hd).getAttribute('data-offset-mm'),await cue(vd).getAttribute('data-offset-mm'));
    await page.getByRole('button',{name:'Repeat / reposition',exact:true}).click();
   }
   await page.getByRole('button',{name:'Preset exposure',exact:true}).click();
   await expectStarterCollimation(page);
   assert.deepEqual(await field(),initial);
   assert.equal(await coordinates.innerText(),'0 / 0 mm');
  }
  assert.deepEqual(errors,[]);await page.close();console.log(width,'automatic/manual exposure, independent patient and field gestures, Polish parity passed');
 }
}finally{await browser?.close();server?.kill()}
