import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {chromium,webkit} from 'playwright';
const url=process.env.BUCKY_BASE_URL||'http://127.0.0.1:4177';
const evidence=process.env.PELVIS_EVIDENCE_PATH;
const trace=process.env.PELVIS_TRACE_SYMPHYSIS==='1';
const viewportWidth=Number(process.env.VIEWPORT_WIDTH??390);
const metadata=JSON.parse(await readFile('scripts/pelvis-review/data/candidate.json','utf8'));
const detectorEvidence=process.env.PELVIS_COMPARE_SCATTER==='1'
 ?JSON.parse(await readFile('scripts/pelvis-review/data/detector/summary.json','utf8')):null;
if(detectorEvidence)assert.equal(detectorEvidence.candidateSha256,metadata.sha256);
const receptorHash=c=>c.evaluate(async canvas=>{
 const rgba=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
 const bytes=await crypto.subtle.digest('SHA-256',rgba);
 return Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
});
const browser=process.env.BROWSER==='webkit'?await webkit.launch():await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-gpu']});
try{
 const page=await browser.newPage({viewport:{width:viewportWidth,height:844},isMobile:viewportWidth<500,hasTouch:viewportWidth<500});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto(url+'/scripts/pelvis-review/');
 await page.getByRole('heading',{name:'AP pelvis: local research preview'}).waitFor({timeout:45000});
 const room=page.getByTestId('room-3d-canvas'),receptor=page.getByTestId('pelvis-review-receptor');
 const open=page.getByRole('button',{name:'Open full test field'});
 const expose=page.getByRole('button',{name:'Simulate exposure'});
 assert.equal(await expose.isEnabled(),false);
 await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>500);
 assert.equal(await receptor.getAttribute('data-state'),'positioning');
 const eye=await receptor.evaluate(c=>c.toDataURL());
 await open.click();
 await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.illuminatedPixels)>100);
 const first=await room.evaluate(c=>c.toDataURL());
 if(evidence){await mkdir(evidence,{recursive:true});await room.screenshot({path:evidence+'/neutral-room.png'});}
 for(const target of metadata.trialSummaries){
  await page.getByLabel('Rotation',{exact:true}).fill(String(target.angle));
  await page.getByLabel('Horizontal position',{exact:true}).fill(String(target.x));
  await page.getByLabel('Vertical position',{exact:true}).fill(String(target.y));
  if(target.angle){
   assert.notEqual(await receptor.evaluate(c=>c.toDataURL()),eye);
   await page.waitForFunction(image=>document.querySelector('[data-testid="room-3d-canvas"]').toDataURL()!==image,first);
  }
  if(evidence&&target.angle===0)await receptor.screenshot({path:evidence+'/neutral-tube-eye.png'});
  await expose.click();
  assert.equal(await receptor.getAttribute('data-state'),'exposed');
  const hash=await receptorHash(receptor);
  assert.equal(hash,target.imageSha256,'Browser exposure must match exactly the offline posed-geometry result');
  if(evidence&&target.angle===0)await receptor.screenshot({path:evidence+'/neutral-exposed.png'});
  if(trace){
   const check=page.getByRole('checkbox',{name:'Show measured detector patches'});
   const overlay=page.getByTestId('joint-ray-patches');
   if(target.angle||target.x||target.y)assert.equal(await check.count(),0,'Do not reuse a neutral trace at a different pose');
   else{
    assert.equal(await overlay.count(),0);
    await check.check();
    assert.equal(await overlay.locator('rect').count(),6);
    assert.match(await page.getByText(/upper patch still crosses/).textContent(),/9\.7 mm/);
    const drawing=await overlay.boundingBox(),base=await receptor.boundingBox();
    assert.ok(drawing&&base&&Object.keys(base).every(k=>Math.abs(drawing[k]-base[k])<.1),'Drawing must match the detector to a fraction of a CSS pixel');
    assert.equal(await receptorHash(receptor),hash,'Trace overlay must not change exposure pixels');
    if(evidence)await page.locator('.receptor-frame').screenshot({path:evidence+'/neutral-trace.png'});
    await check.uncheck();
    assert.equal(await overlay.count(),0);
   }
  }
  if(detectorEvidence){
   const transmitted=detectorEvidence.trials.find(t=>t.angle===target.angle&&t.x===target.x&&t.y===target.y);
   assert.equal(transmitted.baselineSha256,hash);
   assert.equal(await receptor.getAttribute('data-scatter'),'baseline');
   const before=await room.evaluate(c=>c.toDataURL());
   await page.getByRole('radio',{name:'Transmitted scatter'}).check();
   assert.equal(await receptor.getAttribute('data-scatter'),'transmitted');
   assert.equal(await receptorHash(receptor),transmitted.transmittedSha256);
   assert.equal(await room.evaluate(c=>c.toDataURL()),before,'Changing detector scatter must not move/repaint positioning');
   if(evidence&&target.angle===0)await receptor.screenshot({path:evidence+'/neutral-transmitted.png'});
   await page.getByRole('radio',{name:'Baseline scatter'}).check();
   assert.equal(await receptorHash(receptor),hash);
  }
  await page.getByRole('button',{name:'Return to positioning'}).click();
 }
 if(trace){
  await page.route('**/data/symphysis.json',async route=>{
   const valid=await route.fetch();
   const stale=await valid.json();
   stale.candidateSha256='0'.repeat(64);
   await route.fulfill({response:valid,json:stale});
  });
  await page.reload();
  await page.getByRole('heading',{name:'AP pelvis: local research preview'}).waitFor();
  await open.click();
  await expose.click();
  assert.equal(await page.getByRole('checkbox',{name:'Show measured detector patches'}).count(),0,'Stale receipt must not appear');
  assert.equal(await receptorHash(receptor),metadata.trialSummaries[0].imageSha256,'Rejected overlay data must not disrupt exposure');
 }
 assert.deepEqual(errors,[]);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
 console.log(`Four ${viewportWidth} px views positioned, changed in projection, and exposed with exact matched detector output.`);
}finally{await browser.close();}
