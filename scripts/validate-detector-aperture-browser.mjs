import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium,webkit} from 'playwright';
import {expectStarterCollimation,openCollimation} from './browser-collimation.mjs';

const url=process.env.BASE_URL??'http://127.0.0.1:4209';
const server=process.env.BASE_URL?null:spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4209','--strictPort'],{stdio:'inherit'});
const wk=process.env.BROWSER==='webkit';
let browser;
try{
 let ready=false;
 for(let i=0;i<100;i++){
  try{if((await fetch(url)).ok){ready=true;break}}catch{}
  await new Promise(r=>setTimeout(r,250));
 }
 assert.ok(ready,'Detector aperture preview did not start');
 browser=wk?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-gpu','--disable-webgl']});
 for(const width of [390,1280]){
  const touch=width===390,errors=[];
  const page=await browser.newPage({viewport:{width,height:844},isMobile:touch,hasTouch:touch,deviceScaleFactor:1,reducedMotion:'reduce'});
  const activate=target=>touch?target.tap():target.click();
  page.on('pageerror',e=>errors.push(e.message));
  for(const [region,projection] of [['Elbow','AP'],['Abdomen','AP supine'],['Chest','PA erect']]){
   await page.goto(url);
   await activate(page.getByRole('button',{name:'Radiography',exact:true}));
   const selection=page.locator('.exam-selection');
   await activate(selection.locator('.area-card').filter({has:page.getByText(region,{exact:true})}));
   await activate(selection.locator('.area-card').filter({has:page.getByText(projection,{exact:true})}));
   const expose=page.getByTestId('sim-expose');
   await expose.waitFor();
   await page.waitForFunction(()=>{const e=document.querySelector('[data-testid="sim-expose"]');return e instanceof HTMLButtonElement&&!e.disabled;});
   await expectStarterCollimation(page);
   await activate(page.getByRole('button',{name:'Tube’s-eye only',exact:true}));
   const viewport=page.getByTestId('tube-eye-viewport'),canvas=viewport.locator('canvas');
   const centreX=page.getByLabel('Horizontal centring (mm)',{exact:true}),centreY=page.getByLabel('Vertical centring (mm)',{exact:true});
   const w=Number(await page.getByLabel('Collimation width (mm)',{exact:true}).getAttribute('max'));
   const h=Number(await page.getByLabel('Collimation height (mm)',{exact:true}).getAttribute('max'));
   if(region==='Chest'){
    const aid=page.getByRole('switch',{name:'Show recommended area of interest'});
    await aid.check();
    await openCollimation(page,315,315);
    await centreY.fill('-30');
    assert.match(await page.getByTestId('pa-chest-field-review').innerText(),/0\.6 cm below/);
    await aid.uncheck();
   }
   for(const [dx,dy,fw,fh] of [[11,-13,169,175],[-w/2+8,h/2-8,91,97]]){
    await centreX.fill(String(dx));await centreY.fill(String(dy));
    await openCollimation(page,fw,fh);
    await activate(expose);
    await page.waitForFunction(()=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState==='exposed');
    if(region==='Chest'){
     // Air can render at the same grey as unexposed film. Brighten the
     // display only; the mask must remain exactly fixed and dark outside.
     await page.getByRole('slider',{name:'Chest brightness',exact:true}).fill('35');
    }
    const frame=await canvas.evaluate(c=>{
     const a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
     let x0=c.width,y0=c.height,x1=-1,y1=-1,n=0;
     for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(a[4*(y*c.width+x)]!==8){
      x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);n++;
     }
     return {w:c.width,h:c.height,x0,y0,x1,y1,n,flipped:c.dataset.displayFlip==='true'};
    });
    const left=Math.max(0,Math.ceil(w/2+dx-fw/2-.5)),right=Math.min(w,Math.ceil(w/2+dx+fw/2-.5));
    const top=Math.max(0,Math.ceil(h/2+dy-fh/2-.5)),bottom=Math.min(h,Math.ceil(h/2+dy+fh/2-.5));
    assert.deepEqual(frame,{w,h,x0:frame.flipped?w-right:left,y0:top,x1:frame.flipped?w-1-left:right-1,y1:bottom-1,n:(right-left)*(bottom-top),flipped:frame.flipped},
     `${region} ${width} px acquired odd field ${fw} × ${fh} mm at (${dx}, ${dy})`);
    if(process.env.APERTURE_SCREENSHOT&&dx===11)await canvas.screenshot({path:`${process.env.APERTURE_SCREENSHOT}-${region}-${width}.png`});
    await activate(page.getByRole('button',{name:'Repeat / reposition',exact:true}));
   }
   console.log(`${wk?'WebKit':'Chromium'} ${width}px ${region}: actual image has exact shifted and receptor-clipped apertures`);
  }
  assert.deepEqual(errors,[]);
  await page.close();
 }
}finally{await browser?.close();server?.kill();}
