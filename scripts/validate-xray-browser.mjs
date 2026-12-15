import {expectClosedCollimation,openCollimation,verifyTouchCollimation} from './browser-collimation.mjs';
// Functional smoke test of the current registered mesh-based X-ray engine.
// Clinical accuracy is a separate review.
import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
const useWebKit=process.env.BROWSER==='webkit';
const mobile=process.env.VIEWPORT==='desktop'?false:useWebKit||process.env.VIEWPORT==='mobile';
const browser=useWebKit?await webkit.launch({headless:true}):await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-webgl','--disable-gpu']});
try{
 const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:1000},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1});
 const requests=[],errors=[],assetResponses=[];
 page.on('response',r=>{if(r.url().includes('/anatomy/registered-chest/'))assetResponses.push({url:r.url(),status:r.status(),type:r.headers()['content-type'],encoding:r.headers()['content-encoding']})});
 page.on('requestfailed',r=>{if(r.url().includes('/anatomy/registered-chest/'))assetResponses.push({url:r.url(),error:r.failure()?.errorText})});
 page.on('request',r=>requests.push(new URL(r.url()).pathname));
 page.on('pageerror',e=>errors.push(e.message));
 const base=new URL(process.env.BASE_URL??process.env.BUCKY_BASE_URL??'http://127.0.0.1:4173');
 const dev=process.env.CHEST_SOURCE_DEV==='1';
 if(dev)base.searchParams.set('anatomyReview','1');
 await page.goto(base.href);
 await page.getByRole('button',{name:'Enter X-ray room'}).click();
 const exams=page.locator('.exam-selection');
 await exams.getByRole('searchbox').fill('chest');
 await exams.locator('.area-card').click();
 await exams.getByRole('button',{name:'Chest PA erect Open positioning workspace'}).click();
 const workspace=page.getByTestId('sim-case');
 assert.equal(await workspace.locator('.sim-case-detail strong').innerText(),'Chest · PA erect');
 const expose=page.getByTestId('sim-expose');
 await page.waitForFunction(()=>document.querySelector('[data-testid="regional-workspace"]')?.getAttribute('data-anatomy-state')==='ready',null,{timeout:90000});
 await expectClosedCollimation(page);
 assert.ok(requests.includes('/anatomy/radregistry-chest/chest.meshpack.bin'),'PA chest must load its registered mesh');
 assert.ok(requests.includes('/anatomy/radregistry-chest/chest.json'),'Missing anatomical registration');
 assert.equal(await page.getByTestId('regional-workspace').getAttribute('data-anatomy-source'),'radregistry-credited-candidate');
 if(!dev)assert.equal(await page.getByTestId('chest-source-panel').count(),0);
 assert.ok(!requests.some(p=>p.startsWith('/cases/')),'Independent CT volume loaded in mesh workspace');
 const room=page.getByTestId('regional-xray-room');
 assert.equal(await room.getAttribute('data-beam'),'horizontal');
 await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>80,null,{timeout:45000});
 assert.equal(await page.getByTestId('recommended-aoi').count(),0);
 await page.getByRole('switch',{name:'Show recommended area of interest'}).check();
 await page.getByTestId('recommended-aoi').waitFor({state:'attached'});
 const paField=page.getByTestId('pa-chest-field-review');
 const inspiration=page.getByTestId('pa-inspiration-limit');
 assert.equal(await inspiration.count(),0,'The field guide is not an inspiration assessment');
 const vertical=page.getByLabel('Vertical centring (mm)',{exact:true}),width=page.getByLabel('Collimation width (mm)',{exact:true}),height=page.getByLabel('Collimation height (mm)',{exact:true});
 assert.match(await paField.innerText(),/No field on the receptor/);
 assert.equal(await expose.isDisabled(),true);
 await width.fill('350');await height.fill('430');
 assert.match(await paField.innerText(),/9\.4 cm below/);
 await width.fill('315');await height.fill('315');await vertical.fill('-30');
 assert.equal((await paField.innerText()).match(/projected bounds within the field/g)?.length,2);
 assert.match(await paField.innerText(),/0\.7 cm below/);
 await vertical.fill('-75');
 assert.match(await paField.innerText(),/base \(check the costophrenic angle\) outside/);
 await vertical.fill('25');
 assert.match(await paField.innerText(),/apex outside/);
 await page.getByLabel('Horizontal position (mm)',{exact:true}).fill('85');
 assert.match(await paField.innerText(),/opening the jaws cannot capture it/);
 await page.getByLabel('Horizontal position (mm)',{exact:true}).fill('0');
 await vertical.fill('0');await width.fill('0');await height.fill('0');
 await expectClosedCollimation(page);
 await page.getByRole('button',{name:'Adjust collimation',exact:true}).click();
 assert.equal(await page.evaluate(()=>document.activeElement?.id),'collimation-controls');
 await verifyTouchCollimation(page,mobile&&!useWebKit);
 await openCollimation(page);
 await expose.click();
 assert.equal(await page.getByTestId('manual-exposure-critique').count(),0);
 const canvas=page.getByTestId('registered-detector').locator('canvas[aria-label="Regional skeletal radiograph"]');
 await canvas.waitFor({timeout:60000});
 assert.equal(await canvas.getAttribute('data-display-orientation'),'clinical-frontal');
 assert.equal(await canvas.getAttribute('data-display-flip'),'true');
 assert.equal(await page.getByTestId('clinical-orientation-labels').innerText(),'R\nL');
 const stats=await canvas.evaluate(el=>{
  const data=el.getContext('2d').getImageData(0,0,el.width,el.height).data,levels=[];
  for(let i=0;i<data.length;i+=4)levels.push(data[i]);
  levels.sort((a,b)=>a-b);
  return {width:el.width,height:el.height,dynamicRange:levels[Math.floor(levels.length*.9)]-levels[Math.floor(levels.length*.1)],levels:new Set(levels).size};
 });
 assert.equal(stats.width,350);assert.equal(stats.height,430);
 assert.ok(stats.levels>=20&&stats.dynamicRange>25,'Receptor image lacks grayscale information');
 if(dev&&process.env.REGISTERED_CHEST_REVIEW==='1'){
  const atlas=await canvas.evaluate(c=>c.toDataURL());
  await page.getByRole('button',{name:'Try registered scan anatomy',exact:true}).click();
  try{
   await page.waitForFunction(()=>['ready','error'].includes(document.querySelector('[data-testid="chest-source-panel"]')?.getAttribute('data-load-state')??''),null,{timeout:90000});
   assert.equal(await page.getByTestId('chest-source-panel').getAttribute('data-load-state'),'ready',await page.getByTestId('chest-source-error').textContent({timeout:1000}).catch(()=> 'Registered anatomy not ready'));
   assert.match(await page.getByTestId('chest-anatomy-source').innerText(),/Registered scan-derived/);
  }catch(e){
   console.error('Registered chest source diagnostic',JSON.stringify({assetResponses,errors,source:await page.getByTestId('chest-source-panel').innerText().catch(()=> 'missing')}));
   await page.screenshot({path:'/tmp/registered-chest-load-failure.png',fullPage:true}).catch(()=>{});
   throw e;
  }
  await page.waitForFunction(()=>{const b=document.querySelector('[data-testid="sim-expose"]');return b instanceof HTMLButtonElement&&!b.disabled},null,{timeout:90000});
  await expose.click();
  await canvas.waitFor({timeout:60000});
  await page.waitForFunction(previous=>{const c=document.querySelector('canvas[aria-label="Regional skeletal radiograph"]');return c instanceof HTMLCanvasElement&&c.toDataURL()!==previous&&c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===0&&v>60)},atlas,{timeout:60000});
  assert.ok(requests.includes('/anatomy/registered-chest/chest.meshpack.bin'),'Missing hosted registered mesh');
  assert.ok(!requests.some(p=>p.startsWith('/cases/')),'Review loaded independent CT volume');
  assert.equal(await canvas.getAttribute('data-display-flip'),'true');
  console.log('Hosted registered scan geometry loaded and exposed');
 }
 if(dev&&process.env.RADREGISTRY_CHEST_REVIEW==='1'){
  // New PA default is DVC; exercise explicit selection from a different source as well.
  if((await page.getByTestId('chest-anatomy-source').innerText()).includes('Registered DVC')){
   await page.getByRole('button',{name:'Use reference atlas',exact:true}).click();
   await page.waitForFunction(()=>document.querySelector('[data-testid="chest-source-panel"]')?.getAttribute('data-load-state')==='atlas',null,{timeout:90000});
   await expose.click();
   await canvas.waitFor();
  }
  const previous=await canvas.evaluate(c=>c.toDataURL());
  await page.getByRole('button',{name:'Try DVC + BodyParts3D anatomy',exact:true}).click();
  await page.waitForFunction(()=>['ready','error'].includes(document.querySelector('[data-testid="chest-source-panel"]')?.getAttribute('data-load-state')??''),null,{timeout:90000});
  assert.equal(await page.getByTestId('chest-source-panel').getAttribute('data-load-state'),'ready',await page.getByTestId('chest-source-error').textContent({timeout:1000}).catch(()=> 'Review anatomy not ready'));
  assert.match(await page.getByTestId('chest-anatomy-source').innerText(),/Registered DVC \+ BodyParts3D/);
  await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>80,null,{timeout:45000});
  await page.getByRole('button',{name:'Tube’s-eye only',exact:true}).click();
  await page.waitForFunction(()=>{const c=document.querySelector('[data-testid="registered-detector"] canvas');return c?.dataset.renderState==='positioning'&&Number(c.dataset.anatomyPixels)>80},null,{timeout:45000});
  await page.waitForFunction(()=>{const b=document.querySelector('[data-testid="sim-expose"]');return b instanceof HTMLButtonElement&&!b.disabled},null,{timeout:90000});
  await expose.click();
  await canvas.waitFor({timeout:60000});
  await page.waitForFunction(old=>{const c=document.querySelector('canvas[aria-label="Regional skeletal radiograph"]');return c instanceof HTMLCanvasElement&&c.toDataURL()!==old},previous,{timeout:60000});
  assert.ok(requests.includes('/anatomy/radregistry-chest/chest.meshpack.bin'));
  assert.ok(Number(await canvas.getAttribute('data-attenuating-pixels'))>100,'DVC exposure must contain actual anatomical attenuation');
  assert.ok(!requests.some(p=>p.startsWith('/cases/')),'Independent CT volume loaded');
  assert.equal(await canvas.getAttribute('data-display-flip'),'true');
  console.log('DVC + BodyParts3D hosted anatomy loaded and exposed');
 }
 await page.getByRole('button',{name:'Manual exposure',exact:true}).click();
 assert.ok(await page.getByRole('slider',{name:'Technique kVp',exact:true}).isEnabled());
 assert.ok(await page.getByRole('slider',{name:'Technique mAs',exact:true}).isEnabled());
 await expectClosedCollimation(page);
 await openCollimation(page,180,200);
 await expose.click();
 assert.equal(await page.getByLabel('Independent PLATECAANN review').count(),0);
 await page.getByRole('button',{name:'Start fresh manual attempt'}).click();
 const aid=page.getByRole('switch',{name:'Show recommended area of interest'});
 await aid.check(); await aid.uncheck(); await openCollimation(page,180,200); await expose.click();
 assert.equal(await page.getByLabel('Independent PLATECAANN review').count(),0);
 assert.equal(await page.getByTestId('manual-exposure-critique').count(),0);
 await page.getByRole('button',{name:'Start fresh manual attempt'}).click();
 assert.equal(await page.getByRole('switch',{name:'Show recommended area of interest'}).isChecked(),false);
 await page.getByLabel('Technique kVp').fill('100');
 await page.getByLabel('Technique mAs').fill('4');
 await page.getByLabel('Technique SID').fill('160');
 await page.getByLabel('Horizontal centring (mm)',{exact:true}).fill('60');
 await page.getByLabel('Collimation width (mm)',{exact:true}).fill('80');
 await page.getByLabel('Collimation height (mm)',{exact:true}).fill('100');
 await expose.click();
 const critique=page.getByTestId('manual-exposure-critique');
 assert.equal(await critique.count(),0);
 assert.equal(await paField.count(),0);
 assert.equal(await inspiration.count(),0,'Independent review must not reveal feedback before submission');
 await page.getByLabel('Image evidence and rationale').fill('Inferior coverage is incomplete. Recheck the centre before repeating.');
 await page.getByLabel('Acquisition decision').selectOption({label:'Repeat with correction'});
 await page.getByRole('button',{name:'Submit independent review'}).click();
 await critique.waitFor();
 assert.match(await critique.innerText(),/100 kVp · 4 mAs · 160 cm/);
 assert.match(await critique.innerText(),/Field 8.0 × 10.0 cm/);
 assert.match(await paField.innerText(),/potential cut-off/);
 await inspiration.getByRole('heading',{name:'Inspiration: not assessed'}).waitFor();
 await page.getByRole('button',{name:'Repeat / reposition',exact:true}).click();
 assert.equal(await critique.count(),0);
 await page.getByLabel('Horizontal centring (mm)',{exact:true}).fill('0');
 await page.getByLabel('Technique SID').fill('180');
 await openCollimation(page);
 await expose.click();
 assert.equal(await inspiration.count(),0);
 await page.getByLabel('Image evidence and rationale').fill('Both lung bounds fit; assess the model image separately.');
 await page.getByLabel('Acquisition decision').selectOption({label:'Accept'});
 await page.getByRole('button',{name:'Submit independent review'}).click();
 await inspiration.getByRole('heading',{name:'Inspiration: not assessed'}).waitFor();
 assert.equal((await paField.innerText()).match(/projected bounds within the field/g)?.length,2);
 assert.match(await inspiration.innerText(),/not establish adequate inspiration/);
 assert.match(await inspiration.innerText(),/On a clinical image:/);
 await page.getByRole('button',{name:'Repeat / reposition',exact:true}).click();
 await page.getByRole('button',{name:'Preset exposure',exact:true}).click();
 assert.equal(await page.getByLabel('Technique kVp').isDisabled(),true);
 if(dev&&process.env.RADREGISTRY_CHEST_REVIEW==='1'){
  // Failure must clear stale anatomy, disable exposure and permit an independent source.
  await page.route('**/anatomy/radregistry-chest/chest.meshpack.bin',route=>route.abort());
  await page.getByRole('button',{name:'Use reference atlas',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('[data-testid="chest-source-panel"]')?.getAttribute('data-load-state')==='atlas',null,{timeout:90000});
  await page.getByRole('button',{name:'Try DVC + BodyParts3D anatomy',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('[data-testid="chest-source-panel"]')?.getAttribute('data-load-state')==='error',null,{timeout:90000});
  assert.equal(await expose.isDisabled(),true);
  assert.match(await page.getByTestId('chest-anatomy-source').innerText(),/No active model/);
  assert.equal(await page.getByRole('button',{name:'Try registered scan anatomy',exact:true}).isEnabled(),true);
  await page.unroute('**/anatomy/radregistry-chest/chest.meshpack.bin');
  await page.getByRole('button',{name:'Try DVC + BodyParts3D anatomy',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('[data-testid="chest-source-panel"]')?.getAttribute('data-load-state')==='ready',null,{timeout:90000});
  assert.equal(await expose.isEnabled(),true);
 }
 if(!dev){
  await page.route('**/anatomy/radregistry-chest/chest.meshpack.bin',route=>route.abort());
  await page.reload();
  await page.getByRole('button',{name:'Radiography',exact:true}).click();
  for(const label of ['Chest','PA erect'])await page.locator('.exam-selection .area-card').filter({has:page.getByText(label,{exact:true})}).click();
  const failed=page.getByTestId('regional-workspace');
  await page.waitForFunction(()=>document.querySelector('[data-testid="regional-workspace"]')?.getAttribute('data-anatomy-state')==='error');
  assert.ok(await expose.isDisabled());
  assert.equal(await failed.getAttribute('data-anatomy-source'),'');
  await page.unroute('**/anatomy/radregistry-chest/chest.meshpack.bin');
  await page.getByRole('button',{name:'Retry anatomy'}).click();
  await page.waitForFunction(()=>document.querySelector('[data-testid="regional-workspace"]')?.getAttribute('data-anatomy-state')==='ready',null,{timeout:90000});
  await expectClosedCollimation(page);
 }
 assert.deepEqual(errors,[],'Browser error during acquisition');
 console.log('PA chest registered anatomy, room and receptor image passed',stats);
 await page.close();
}finally{await browser.close()}
