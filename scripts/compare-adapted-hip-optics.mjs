import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {closeCollimationForComparison,openCollimation} from './browser-collimation.mjs';

const source=process.env.HIP_OPTICAL_REFERENCE;
assert.ok(source,'HIP_OPTICAL_REFERENCE must point to the prior production build');
const out=process.env.HIP_OPTICAL_EVIDENCE??'/tmp/hip-optical-browser';
const sites=[[4181,source],[4199,process.env.HIP_OPTICAL_DIST??'dist']];
const servers=sites.map(([port,dir])=>spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',String(port),'--strictPort','--bypass-lock','--outDir',dir],{stdio:'inherit'}));
let browser;
try{
 await mkdir(out,{recursive:true});
 for(const [port] of sites){
  let ready=false;
  for(let i=0;i<80&&!ready;i++){try{ready=(await fetch('http://127.0.0.1:'+port)).ok}catch{}if(!ready)await new Promise(r=>setTimeout(r,250));}
  assert.ok(ready,'Preview did not start on port '+port);
 }
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-webgl','--disable-gpu','--no-sandbox']});
 for(const width of [390,1280]){
  const outputs=[];
  for(const [port] of sites){
   const page=await browser.newPage({viewport:{width,height:850},hasTouch:width===390,isMobile:width===390,deviceScaleFactor:1});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto('http://127.0.0.1:'+port);
   await page.getByRole('button',{name:'Radiography',exact:true}).click();
   await page.getByRole('region',{name:'Adapted views',exact:true}).getByRole('button',{name:/Horizontal-beam lateral hip/}).click();
   const workspace=page.getByTestId('adapted-hip-workspace');
   const canvas=workspace.getByTestId('adapted-hip-detector-preview');
   const panel=workspace.locator('.adapted-hip-detector-frame');
   const signatures=[];
   for(const side of ['Left','Right']){
    await workspace.getByRole('button',{name:side+' hip',exact:true}).click();
    await workspace.getByRole('button',{name:'Show centred example'}).click();
    const data=await canvas.evaluate(c=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve([c.width,c.height,Number(c.dataset.anatomyPixels),c.toDataURL()])))));
    assert.ok(data[2]>0);
    signatures.push({data,path:await workspace.getByTestId('hip-central-ray-path').innerText(),diagram:await workspace.getByTestId('cross-table-plan').innerHTML()});
    await panel.screenshot({path:`${out}/${width}-${side}-${port}.png`});
   }
   assert.equal(await page.getByTestId('sim-expose').count(),0);
   await workspace.getByRole('button',{name:/Change examination/}).click();
   await page.getByRole('button',{name:/^Hip\s+AP/}).click();
   await page.locator('.area-card').filter({has:page.getByText('AP',{exact:true})}).click();
   await page.waitForFunction(()=>document.querySelector('[data-testid="regional-workspace"]')?.getAttribute('data-anatomy-state')==='ready');
   await closeCollimationForComparison(page);await openCollimation(page);
   await page.getByRole('button',{name:'Tube’s-eye only',exact:true}).click();
   const eye=page.getByTestId('tube-eye-viewport').locator('canvas');
   await page.waitForFunction(()=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState==='positioning');
   const controlEye=await eye.evaluate(c=>c.toDataURL());
   await page.getByTestId('sim-expose').click();
   await page.waitForFunction(()=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState==='exposed');
   outputs.push({signatures,controlEye,controlXray:await eye.evaluate(c=>c.toDataURL())});
   assert.deepEqual(errors,[]);
   await page.close();
  }
  for(let i=0;i<2;i++){
   const [a,b]=outputs.map(o=>o.signatures[i]);
   assert.deepEqual(a.data.slice(0,2),[160,180]);assert.deepEqual(b.data.slice(0,2),[300,240]);
   assert.notEqual(a.data[3],b.data[3]);
   assert.equal(a.path,b.path);assert.equal(a.diagram,b.diagram);
  }
  assert.equal(outputs[0].controlEye,outputs[1].controlEye);
  assert.equal(outputs[0].controlXray,outputs[1].controlXray);
  console.log(width,'both adapted optical views improved sampling; plan, obstruction feedback and standard AP eye/exposure exactly match');
 }
}finally{await browser?.close();for(const process of servers)process.kill();}
