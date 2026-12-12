import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {expectStarterCollimation,openCollimation} from './browser-collimation.mjs';

const address='http://127.0.0.1:4181',server=spawn(process.execPath,['node_modules/vite/bin/vite.js',...(process.env.BUCKY_DEV==='1'?[]:['preview']),'--host','127.0.0.1','--port','4181','--strictPort'],{stdio:'inherit'});
let browser;
try{
 let reachable=false;
 for(let i=0;i<80;i++){try{if((await fetch(address)).ok){reachable=true;break}}catch{}await new Promise(r=>setTimeout(r,250))}
 assert.ok(reachable,'Preview server did not start');
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-gpu','--disable-webgl','--no-sandbox']});
 await mkdir('browser-artifacts',{recursive:true});
 for(const width of [390,1280]){
 const page=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:1,isMobile:width===390,hasTouch:width===390,reducedMotion:'reduce'}),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.goto(address);
 await page.getByRole('button',{name:'Radiography',exact:true}).click();
 const adapted=page.getByRole('region',{name:'Adapted views',exact:true});
 await adapted.getByRole('button',{name:/Horizontal-beam lateral hip/}).click();
 const work=page.getByTestId('adapted-hip-workspace'),canvas=page.getByTestId('adapted-hip-detector-preview');
 await page.waitForFunction(()=>Number(document.querySelector('[data-testid="adapted-hip-detector-preview"]')?.dataset.anatomyPixels)>0);
 assert.match(await work.getByTestId('adapted-hip-limit').innerText(),/Exposure and image credit are unavailable/);
 assert.equal(await page.getByTestId('sim-expose').count(),0);
 assert.equal(await page.getByRole('button',{name:'Accept image'}).count(),0);
 const target=page.getByTestId('hip-target-error');
 assert.ok(parseFloat(await target.innerText())>20);
 await work.getByRole('button',{name:'Show centred example'}).click();
 async function zero(){
  await page.waitForFunction(()=>document.querySelector('[data-testid="hip-target-error"]')?.textContent==='0.0 mm');
  assert.equal((await work.getByTestId('hip-alignment').innerText()).match(/0\.0/g)?.length,4);
  const hit=page.getByTestId('hip-detector-hit');
  assert.ok(Math.abs(Number(await hit.getAttribute('cx')))<1e-6);
  assert.ok(Math.abs(Number(await hit.getAttribute('cy')))<1e-6);
 }
 await zero();
 const bone=page.getByTestId('hip-femur-path'),deck=page.getByTestId('hip-deck-path');
 assert.equal(await bone.innerText(),'Crosses the opposite femur.');
 assert.equal(await page.getByTestId('hip-femur-path-hit').count(),1);
 assert.equal(await deck.innerText(),'Does not cross the modelled trolley deck.');
 const deckHeight=work.getByRole('slider',{name:'Trolley deck height',exact:true});
 await deckHeight.fill('900');
 assert.equal(await deck.innerText(),'Crosses the modelled trolley deck.');
 assert.equal(await page.getByTestId('hip-deck-path-hit').count(),1);
 assert.equal(await page.getByTestId('hip-femur-path-hit').count(),0);
 await deckHeight.fill('970');
 assert.equal(await deck.innerText(),'Does not cross the modelled trolley deck.');
 assert.equal(await bone.innerText(),'Does not cross the modelled opposite femur.');
 await work.getByRole('button',{name:'Show centred example'}).click();await zero();
 const snapshot=await canvas.evaluate(c=>c.toDataURL());
 const tube=page.getByTestId('hip-beam-plan'),receiver=page.getByTestId('hip-detector-plan');
 const x=await tube.getAttribute('x1'),x2=await tube.getAttribute('x2'),detector=await receiver.getAttribute('points');
 const yaw=work.getByRole('slider',{name:'Trolley angle',exact:true});
 await yaw.fill('32');await yaw.press('ArrowLeft');assert.equal(await yaw.inputValue(),'31');
 await page.waitForFunction(previous=>document.querySelector('[data-testid="adapted-hip-detector-preview"]')?.toDataURL()!==previous,snapshot);
 assert.ok(parseFloat(await target.innerText())>1);
 await work.getByRole('slider',{name:'Trolley deck height',exact:true}).fill('800');
 assert.ok(parseFloat(await target.innerText())>=40,'Lifting the trolley must change target height, not the tube');
 assert.equal(await tube.getAttribute('x1'),x);assert.equal(await tube.getAttribute('x2'),x2);assert.equal(await receiver.getAttribute('points'),detector);
 await work.getByRole('button',{name:'Right hip',exact:true}).click();
 await work.getByRole('button',{name:'Show centred example'}).click();
 await zero();
 assert.ok(Number(await tube.getAttribute('x1'))>0);
 assert.equal(await bone.innerText(),'Crosses the opposite femur.');
 await work.getByRole('button',{name:'Detector',exact:true}).click();
 await work.getByRole('slider',{name:'Detector height',exact:true}).fill('925');
 assert.equal(await target.innerText(),'0.0 mm','Moving only detector must not change beam miss at hip');
 assert.ok((await work.getByTestId('hip-alignment').innerText()).match(/Beam miss at detector centre\s+[1-9]/));
 await work.getByRole('slider',{name:'Detector height',exact:true}).fill('1040');
 assert.match(await page.getByTestId('hip-central-ray-path').innerText(),/Not checked/);
 assert.equal(await page.getByTestId('hip-femur-path-hit').count(),0);
 await work.getByRole('button',{name:'Tube',exact:true}).click();
 await work.getByRole('slider',{name:'Tube angle in plan',exact:true}).fill('0');
 assert.ok(parseFloat(await target.innerText())>20);
 await work.getByRole('button',{name:'Show centred example'}).click();await zero();
 assert.ok(await work.evaluate(el=>el.scrollWidth<=el.clientWidth+3),'Adapted workspace must not overflow phone width');
 await page.evaluate(()=>window.scrollTo(0,0));
 const centredPixels=await canvas.evaluate(c=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(Number(c.dataset.anatomyPixels))))));
 assert.ok(centredPixels>0,'Centred detector preview must have painted before capture');
 const overlayBackground=await work.locator('.adapted-hip-detector-frame svg').evaluate(el=>getComputedStyle(el).backgroundColor);
 assert.equal(overlayBackground,'rgba(0, 0, 0, 0)','The detector overlay must not hide the rendered patient');

 await page.screenshot({path:`browser-artifacts/adapted-horizontal-beam-hip-${width}.png`,fullPage:true});
 await page.getByRole('button',{name:/Change examination/}).click();
 await page.getByRole('button',{name:/^Hip\s+AP/}).click();
 await page.getByRole('region',{name:'Adapted views'}).getByRole('button',{name:/Horizontal-beam lateral hip/}).waitFor();
 await page.locator('.area-card').filter({has:page.getByText('AP',{exact:true})}).click();
 await page.waitForFunction(()=>document.querySelector('[data-testid="regional-workspace"]')?.getAttribute('data-anatomy-state')==='ready');
 await expectStarterCollimation(page);await openCollimation(page);
 await page.getByTestId('sim-expose').click();
 await page.waitForFunction(()=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState==='exposed');
 assert.equal(await page.getByRole('button',{name:'Accept image'}).count(),1);
 assert.deepEqual(errors,[]);
 await page.close();
 console.log('Adapted hip',width,': both sides, native femur interception, deck, off-panel guard, independent geometry, no exposure, AP control passed.');
 }
}finally{await browser?.close();server.kill();}
