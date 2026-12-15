import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {chromium,webkit} from 'playwright';
import {openCollimation} from './browser-collimation.mjs';
const engine=process.env.BROWSER==='webkit'?webkit:chromium;
const browser=await engine.launch(engine===chromium?{executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox']}:{});
// Set OPTICS_EVIDENCE to save frames. For controlled A/B comparisons, first
// capture the exact parent with OPTICS_LEGACY=1, then set OPTICS_BASELINE to
// that evidence directory while validating the new build in the same engine.
const out=process.env.OPTICS_EVIDENCE,prior=process.env.OPTICS_BASELINE,legacy=process.env.OPTICS_LEGACY==='1';
if(out)await mkdir(out,{recursive:true});
try {
for(const width of [390,1280])for(const [region,projection] of [['Elbow','AP'],['Chest','PA erect'],['Abdomen','AP supine']]){
 const page=await browser.newPage({viewport:{width,height:950},deviceScaleFactor:width===390?3:1,hasTouch:width===390,isMobile:width===390,reducedMotion:'reduce'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(process.env.BASE_URL??'http://127.0.0.1:4173/');
 await page.getByRole('button',{name:'Radiography',exact:true}).click();
 const exams=page.locator('.exam-selection');
 await exams.locator('.area-card').filter({has:page.getByText(region,{exact:true})}).click();
 await exams.locator('.area-card').filter({has:page.getByText(projection,{exact:true})}).click();
 await page.getByRole('button',{name:'Tube’s-eye only',exact:true}).click();
 const viewport=page.getByTestId('tube-eye-viewport'),eye=viewport.locator('canvas');
 const wait=state=>page.waitForFunction(state=>{const c=document.querySelector('[data-testid="tube-eye-viewport"] canvas');return c?.dataset.renderState===state&&(state==='positioning'?Number(c.dataset.anatomyPixels)>0:Number(c.dataset.attenuatingPixels)>0)},state,{timeout:60000});
 await wait('positioning');
 const stats=()=>eye.evaluate(c=>{const r=c.getBoundingClientRect();return {width:c.width,height:c.height,css:[r.width,r.height],dpr:devicePixelRatio,png:c.toDataURL()};});
 const key=engine.name()+'-'+width+'-'+region;
 const preview=await stats();
 const optical=region==='Elbow'?[300,240]:region==='Chest'?[512,640]:[350,430];
 assert.deepEqual([preview.width,preview.height],optical.map(n=>n*(legacy?1:2)));
 if(out){
  await writeFile(out+'/'+key+'-optical.png',Buffer.from(preview.png.split(',')[1],'base64'));
  await eye.screenshot({path:out+'/'+key+'-display.png'});
 }
 await openCollimation(page);
 const overlay=viewport.getByTestId('collimation-overlay');
 const field=await overlay.evaluate(c=>{const r=c.getBoundingClientRect();return [r.width,r.height]});
 await page.getByTestId('sim-expose').click();
 await wait('exposed');
 const exposure=await stats();
 assert.deepEqual([exposure.width,exposure.height],region==='Elbow'?[300,240]:[350,430]);
 // Native canvas layout may include a 1 px border on each end in WebKit.
 assert.ok(field.every((n,i)=>Math.abs(n-preview.css[i])<=2.01),'Light overlay and optical view must occupy the same frame');
 const exposed=Buffer.from(exposure.png.split(',')[1],'base64');
 if(prior){
  const original=JSON.parse(await readFile(prior+'/'+key+'.json','utf8'));
  assert.deepEqual(field,original.field,'CSS and pointer geometry must match the parent');
  assert.deepEqual(preview.css,original.canvas,'Displayed optical canvas must match the parent');
  assert.deepEqual(exposed,await readFile(prior+'/'+key+'-exposure.png'),'Acquired X-ray must remain byte-for-byte unchanged');
 }
 if(out){
  await writeFile(out+'/'+key+'-exposure.png',exposed);
  await writeFile(out+'/'+key+'.json',JSON.stringify({field,canvas:preview.css}));
 }
 assert.deepEqual(errors,[]);
 console.log(region,width,JSON.stringify({preview:[preview.width,preview.height,preview.css,preview.dpr],exposure:[exposure.width,exposure.height],field}));
 await page.close();
}
} finally {await browser.close();}
