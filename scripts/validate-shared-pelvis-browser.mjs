import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {chromium,webkit} from 'playwright';
const url=process.env.BUCKY_BASE_URL||'http://127.0.0.1:4177';
const evidence=process.env.PELVIS_EVIDENCE_PATH;
const metadata=JSON.parse(await readFile('scripts/pelvis-review/data/candidate.json','utf8'));
const browser=process.env.BROWSER==='webkit'?await webkit.launch():await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-gpu']});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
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
  const hash=await receptor.evaluate(async c=>{
   const rgba=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
   const bytes=await crypto.subtle.digest('SHA-256',rgba);
   return Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
  });
  assert.equal(hash,target.imageSha256,'Browser exposure must match exactly the offline posed-geometry result');
  if(evidence&&target.angle===0)await receptor.screenshot({path:evidence+'/neutral-exposed.png'});
  await page.getByRole('button',{name:'Return to positioning'}).click();
 }
 assert.deepEqual(errors,[]);
 console.log('Four 390 px views positioned, changed in projection, and exposed with exact matched detector output.');
}finally{await browser.close();}
