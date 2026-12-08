// Local dev-only test. Chrome desktop and a phone-sized viewport.
// This is not a benchmark of physical phone hardware.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const host='http://127.0.0.1:4177';
const fixture=host+'/scripts/native-skin-review/';
const output=process.env.NATIVE_REVIEW_BROWSER_OUTPUT??'/tmp/native-skin-browser';
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','4177','--strictPort'],{stdio:'inherit'});
let browser;
try{
 await mkdir(output,{recursive:true});
 let ready=false;
 for(let attempt=0;attempt<80&&!ready;attempt++){
  try{ready=(await fetch(fixture)).ok;}catch{}
  if(!ready)await new Promise(r=>setTimeout(r,250));
 }
 assert.ok(ready);
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-webgl','--disable-gpu']});
 const reports=[];
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:850},deviceScaleFactor:1,hasTouch:width===390,isMobile:width===390});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  for(const angle of [0,18,35]){
   await page.goto(fixture+'?angle='+angle);
   const room=page.getByTestId('room-3d-canvas'),eye=page.getByTestId('native-eye');
   await eye.waitFor({timeout:60000});
   await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>0,null,{timeout:60000});
   const snapshot=()=>page.evaluate(()=>{
    const capture=tag=>{
     const c=document.querySelector('[data-testid="'+tag+'"]');
     const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
     let mask=2166136261;
     for(let i=0;i<d.length;i+=4){
      const skin=tag==='native-eye'?d[i+3]>0:d[i]-d[i+1]>12&&d[i+1]-d[i+2]>8;
      mask=Math.imul(mask^(skin?1:0),16777619);
     }
     return {png:c.toDataURL(),w:c.width,h:c.height,mask,pixels:c.dataset.anatomyPixels};
    };
    // Capture the actual rendered canvases and their optical masks.
    return {room:capture('room-3d-canvas'),eye:capture('native-eye')};
   });
   const start=await snapshot();
   const startTime=Date.now();
   await page.getByRole('button',{name:'Use source normals'}).click();
   await page.waitForFunction(()=>document.querySelector('[data-testid="native-eye"]')?.dataset.variant==='source');
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const wallMs=Date.now()-startTime;
   const end=await snapshot();
   for(const channel of ['room','eye']){
    assert.ok(start[channel].png!==end[channel].png,channel+' should use the source normals');
    assert.equal(start[channel].pixels,end[channel].pixels,channel+' geometry moved');
    assert.equal(start[channel].w,end[channel].w);
    assert.equal(start[channel].h,end[channel].h);
    assert.equal(start[channel].mask,end[channel].mask);
    for(const [variant,frame] of [['compact',start],[ 'source',end]])
     await writeFile(output+'/'+width+'-'+angle+'-'+channel+'-'+variant+'.png',Buffer.from(frame[channel].png.split(',')[1],'base64'));
   }
   await page.getByRole('button',{name:'Use compact normals'}).click();
   await page.waitForFunction(()=>document.querySelector('[data-testid="native-eye"]')?.dataset.variant==='default');
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const returned=await snapshot();
   assert.equal(start.room.png,returned.room.png);
   assert.equal(start.eye.png,returned.eye.png);
   assert.deepEqual(errors,[]);
   reports.push({width,angle,eyePixels:start.eye.w*start.eye.h,roomAnatomyPixels:Number(start.room.pixels),wallMs});
  }
  await page.close();
 }
 await writeFile(output+'/report.json',JSON.stringify(reports,null,2)+'\n');
 console.log(reports);
}finally{await browser?.close();server.kill();}
