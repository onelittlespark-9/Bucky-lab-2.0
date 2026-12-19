import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {openCollimation} from './browser-collimation.mjs';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-gpu']});
const old=process.env.HIP_OPTICAL_BASELINE,newer=process.env.HIP_OPTICAL_CANDIDATE;
assert.ok(old&&newer);
try{
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:850},isMobile:width===390,hasTouch:width===390,reducedMotion:'reduce'});
  page.setDefaultTimeout(60000);
  const room=page.getByTestId('room-3d-canvas'),eye=page.getByTestId('tube-eye-viewport').locator('canvas');
  const img=async c=>c.evaluate(c=>c.toDataURL());
  async function hit(url){
   await page.goto(url);
   await page.getByRole('button',{name:'Radiography',exact:true}).click();
   await page.getByRole('button',{name:/^Hip\s+AP/}).click();
   await page.locator('.area-card').filter({has:page.getByText('AP',{exact:true})}).click();
   const ready=()=>page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>300&&Number(document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.anatomyPixels)>900);
   await ready();
   await page.getByRole('button',{name:'Right hip',exact:true}).click();
   await page.getByRole('slider',{name:'Patient rotation (°)',exact:true}).fill('35');
   await ready();
   await room.evaluate(c=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const translucent=[await img(room),await img(eye)];
   await page.getByRole('button',{name:'Show patient surface',exact:true}).click();
   await page.waitForFunction(old=>document.querySelector('[data-testid="tube-eye-viewport"] canvas').toDataURL()!==old,translucent[1]);
   const solid=[await img(room),await img(eye)];
   assert.notEqual(solid[1],translucent[1]);
   await openCollimation(page,208,250);
   await page.getByTestId('sim-expose').click();
   await page.waitForFunction(()=>document.querySelector('[data-testid="tube-eye-viewport"] canvas').dataset.renderState==='exposed');
   assert.ok(Number(await eye.getAttribute('data-attenuating-pixels'))>10000);
   return {translucent,solid,film:await img(eye)};
  }
  const a=await hit(old),b=await hit(newer);
  assert.equal(a.film,b.film,'Display normals must not change X-ray pixels');
  for(const mode of ['translucent','solid'])for(let i=0;i<2;i++){
   const delta=await page.evaluate(async urls=>{
    const arrays=await Promise.all(urls.map(async url=>{
     const im=new Image();im.src=url;await im.decode();
     const canvas=document.createElement('canvas');canvas.width=im.width;canvas.height=im.height;
     const ctx=canvas.getContext('2d');ctx.drawImage(im,0,0);
     return ctx.getImageData(0,0,canvas.width,canvas.height).data;
    }));
    let max=0,changed=0;
    if(arrays[0].length!==arrays[1].length)throw Error('Mismatched viewport');
    for(let j=0;j<arrays[0].length;j++){const d=Math.abs(arrays[0][j]-arrays[1][j]);max=Math.max(max,d);changed+=Number(d>2);}
    return {max,changed,total:arrays[0].length};
   },[a[mode][i],b[mode][i]]);
   assert.ok(delta.changed<delta.total*.001,JSON.stringify({width,mode,i,delta}));
   console.log({width,mode,view:i?'tube eye':'room',delta});
  }
  await page.close();
 }
}finally{await browser.close();}
