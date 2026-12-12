import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {closeCollimationForComparison,openCollimation} from './browser-collimation.mjs';

const prior=process.env.NORMALS_BASELINE;
assert.ok(prior,'Set NORMALS_BASELINE to the exact parent production build');
const sites=[[4181,prior],[4199,process.env.NORMALS_DIST??'dist']];
const out=process.env.NORMALS_EVIDENCE??'/tmp/skin-normal-browser';
const servers=sites.map(([port,dir])=>spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',String(port),'--strictPort','--bypass-lock','--outDir',dir],{stdio:'inherit'}));
const views=[['Lumbar spine','Lateral',true],['Thoracic spine','Lateral',true],['Abdomen','AP supine',false],['Chest','PA erect',false],['Hip','AP',false]];
let browser;
try{
 await mkdir(out,{recursive:true});
 for(const [port] of sites){
  let ready=false;
  for(let i=0;i<100&&!ready;i++){try{ready=(await fetch('http://127.0.0.1:'+port)).ok}catch{}if(!ready)await new Promise(r=>setTimeout(r,250));}
  assert.ok(ready,'Preview not reachable '+port);
 }
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-webgl','--disable-gpu','--no-sandbox']});
 for(const width of [390,1280])for(const [region,projection,lateral] of views){
  const results=[];
  for(const [port] of sites){
   const page=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:1,hasTouch:width===390,isMobile:width===390,reducedMotion:'reduce'});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto('http://127.0.0.1:'+port);
   await page.getByRole('button',{name:'Radiography',exact:true}).click();
   const exams=page.locator('.exam-selection');
   await exams.locator('.area-card').filter({has:page.getByText(region,{exact:true})}).click();
   await exams.locator('.area-card').filter({has:page.getByText(projection,{exact:true})}).click();
   const room=page.getByTestId('room-3d-canvas');
   await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>100);
   await closeCollimationForComparison(page);
   await page.getByRole('button',{name:'Light on',exact:true}).click();
   assert.equal(await page.getByTestId('rigid-spine-arm-limit').count(),port===4199&&lateral?1:0);
   const stats=await room.evaluate(c=>{
    const {width:w,height:h}=c,rgba=c.getContext('2d').getImageData(0,0,w,h).data;
    const isSkin=i=>rgba[i*4]>rgba[i*4+1]+13&&rgba[i*4+1]>rgba[i*4+2]+9;
    let shape='',edges=[];
    for(let i=0;i<w*h;i++)shape+=isSkin(i)?'1':'0';
    for(let y=2;y<h-2;y++)for(let x=2;x<w-2;x++){
     const i=y*w+x,r=[i-2,i+2,i-w*2,i+w*2];
     if(!isSkin(i)||!r.every(isSkin))continue;
     edges.push(Math.abs(rgba[i*4]*4-r.reduce((s,j)=>s+rgba[j*4],0)));
    }
    edges.sort((a,b)=>a-b);
    return {shape,px:edges.length,p95:edges[Math.floor(edges.length*.95)]};
   });
   const pixels=await room.getAttribute('data-anatomy-pixels');
   if(lateral&&width===390)await room.screenshot({path:`${out}/${region.toLowerCase().split(' ')[0]}-${port}.png`});
   await page.getByRole('button',{name:'Tube’s-eye only',exact:true}).click();
   const eye=page.getByTestId('tube-eye-viewport').locator('canvas');
   const wait=state=>page.waitForFunction(state=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState===state,state);
   await wait('positioning');
   const preview=await eye.evaluate(c=>c.getAttribute('data-anatomy-pixels'));
   await openCollimation(page);
   await page.getByTestId('sim-expose').click();
   await wait('exposed');
   results.push({pixels,stats,preview,image:await eye.evaluate(c=>c.toDataURL())});
   assert.deepEqual(errors,[]);
   await page.close();
  }
  const [a,b]=results;
  assert.equal(a.pixels,b.pixels,'Actual room silhouette coverage unchanged');
  assert.ok(a.stats.shape===b.stats.shape,'Visible optical skin silhouette unchanged');
  assert.equal(a.preview,b.preview,'Tube-eye coverage unchanged');
  assert.equal(a.image,b.image,'Acquired image unchanged');
  if(lateral)assert.ok(b.stats.p95<a.stats.p95,region+' must reduce visible skin grain');
  console.log(width,region,projection,'p95',a.stats.p95,'→',b.stats.p95,'skin',b.stats.px,'same silhouette and X-ray');
 }
}finally{await browser?.close();for(const server of servers)server.kill();}
