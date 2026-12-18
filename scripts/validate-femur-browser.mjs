import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium,webkit} from 'playwright';
import {expectStarterCollimation,openCollimation} from './browser-collimation.mjs';

const base=process.env.BUCKY_BASE_URL??'http://127.0.0.1:4177';
const original=process.env.FEMUR_BASELINE_URL,output=process.env.FEMUR_EVIDENCE_DIR??'/tmp/femur-browser';
const browser=process.env.BROWSER==='webkit'?await webkit.launch():await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-gpu']});
try{
 await mkdir(output,{recursive:true});
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:850},isMobile:width===390,hasTouch:width===390,deviceScaleFactor:1,reducedMotion:'reduce'});
  page.setDefaultTimeout(60000);
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  const inspect=page.getByTestId('tube-eye-viewport').locator('canvas');
  const support=()=>page.getByTestId('regional-workspace').getAttribute('data-femur-support-mm');
  const capture=async(canvas,name)=>{const data=await canvas.evaluate(c=>c.toDataURL());if(name)await writeFile(output+'/'+width+'-'+name+'.png',Buffer.from(data.split(',')[1],'base64'));return data;};
  async function captureRoom(name){
   // CSS/backing-canvas resize can clear a just-mounted frame after the
   // anatomy counter was set. Capture only a painted frame with skin pixels.
   const painted=await page.waitForFunction(()=>{
    const c=document.querySelector('[data-testid="room-3d-canvas"]');
    if(!c||Number(c.dataset.anatomyPixels)<100)return false;
    const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    let skin=0;
    for(let i=0;i<pixels.length;i+=16)
     if(pixels[i+3]===255&&pixels[i]>pixels[i+1]+10&&pixels[i]>pixels[i+2]+14&&++skin>100)return c.toDataURL();
    return false;
   });
   const data=await painted.jsonValue();
   if(name)await writeFile(output+'/'+width+'-'+name+'.png',Buffer.from(data.split(',')[1],'base64'));
   return data;
  }
  async function setup(url,region,projection){
   await page.goto(url);
   await page.getByRole('button',{name:'Radiography',exact:true}).click();
   await page.locator('.exam-selection .area-card').filter({has:page.getByText(region,{exact:true})}).click();
   await page.locator('.exam-selection .area-card').filter({has:page.getByText(projection,{exact:true})}).click();
   await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>0,null,{timeout:60000});
   await expectStarterCollimation(page);
  }
  async function eye(){
   await page.getByRole('button',{name:'Tube’s-eye only',exact:true}).click();
   await page.waitForFunction(()=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState==='positioning');
  }
  async function expose(w,h){
   await openCollimation(page,w,h);
   await page.getByTestId('sim-expose').click();
   await page.waitForFunction(()=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState==='exposed');
   assert.ok(Number(await inspect.getAttribute('data-attenuating-pixels'))>1000);
  }
  for(const projection of ['AP','Lateral']){
   const key=projection.toLowerCase();
   let olderProximal,olderDistal,olderRoom,olderEye;
   if(original){
    await setup(original,'Femur',projection);
    await captureRoom(key+'-old-room');await eye();await capture(inspect,key+'-old-eye');
    const repeat=()=>page.getByRole('button',{name:'Repeat / reposition',exact:true}).click();
    // Match the acquisition count and noise seed used by the candidate.
    await expose(140,85);
    await repeat();
    await expose();
    olderProximal=await capture(inspect,key+'-old-ray');
    await page.getByRole('button',{name:'Repeat / reposition',exact:true}).click();
    await page.getByRole('button',{name:'Distal (knee end)',exact:true}).click();
    await page.getByRole('button',{name:'3D room',exact:true}).click();
    await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>0);
    olderRoom=await captureRoom(key+'-old-distal-room');
    await eye();
    olderEye=await capture(inspect,key+'-old-distal-eye');
    if(projection==='AP'){await expose(350,369);await repeat();await expose(350,370);await repeat();}
    const y=page.getByRole('slider',{name:'Vertical position (mm)'});
    await y.fill('240');
    await expose();
    await repeat();
    await y.fill('105');
    await expose();
    olderDistal=await capture(inspect,key+'-old-distal-ray');
   }
   await setup(base,'Femur',projection);
   assert.equal(await support(),'0.000');
   const skin=page.getByRole('slider',{name:'Skin opacity',exact:true});
   assert.equal(await skin.inputValue(),'0.45');
   const translucent=await captureRoom(key+'-proximal-translucent');
   await page.getByRole('button',{name:'Show patient surface',exact:true}).click();
   await page.waitForFunction(previous=>document.querySelector('[data-testid="room-3d-canvas"]').toDataURL()!==previous,translucent);
   const selector=page.getByRole('region',{name:'Femur exposure fields'});
   const proximal=selector.getByRole('button',{name:'Proximal (hip end)'});
   const distal=selector.getByRole('button',{name:'Distal (knee end)'});
   assert.equal(await proximal.getAttribute('aria-pressed'),'true');
   assert.equal(await page.getByLabel('Collimation height (mm)',{exact:true}).getAttribute('max'),'430');
   await captureRoom(key+'-proximal-room');await eye();await capture(inspect,key+'-proximal-eye');
   const save=page.getByRole('button',{name:'Save this field'});
   assert.equal(await page.getByRole('slider',{name:'Vertical position (mm)'}).inputValue(),'-105');
   await expose(140,85);
   assert.ok(await save.isDisabled());
   assert.match(await page.getByTestId('femur-field-coverage').innerText(),/cut off/);
   assert.equal(await page.getByTestId('femur-saved-fields').count(),0);
   assert.equal(await page.getByTestId('exposure-dock').getByRole('button',{name:'Accept image'}).count(),0);
   await page.getByRole('button',{name:'Repeat / reposition',exact:true}).click();
   await expose();
   assert.ok(await save.isEnabled());
   const first=await capture(inspect,key+'-proximal-ray');
   await save.click();
   const saved=page.getByTestId('femur-saved-fields');
   const proximalImage=saved.getByLabel('Saved Proximal (hip end) radiograph',{exact:true});
   assert.match(await saved.innerText(),/single view does not cover/);
   assert.equal(await capture(proximalImage),first);
   await distal.click();
   assert.equal(await distal.getAttribute('aria-pressed'),'true');
   assert.equal(await page.getByRole('slider',{name:'Vertical position (mm)'}).inputValue(),'105');
   await expectStarterCollimation(page);
   assert.equal(await support(),projection==='AP'?'-29.530':'-18.833');
   if(original){
    await page.getByRole('button',{name:'3D room',exact:true}).click();
    await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>0);
    assert.notEqual(await captureRoom(key+'-distal-room'),olderRoom);
    await eye();
   }
   const distalEye=await capture(inspect,key+'-distal-eye');
   if(original)assert.notEqual(distalEye,olderEye);
   if(projection==='AP'){
    await expose(350,369);
    assert.equal(await page.getByTestId('femur-field-coverage').getAttribute('data-coverage'),'jaw-cutoff');
    assert.match(await page.getByTestId('femur-field-coverage').innerText(),/bottom/);
    assert.ok(await save.isDisabled());
    assert.ok(await inspect.evaluate(c=>{
     const rgba=c.getContext('2d').getImageData(0,399,c.width,1).data;
     return rgba.every((x,i)=>x===(i%4===3?255:8));
    }),'No captured detector cells in row 399');
    await page.getByRole('button',{name:'Repeat / reposition',exact:true}).click();
    await expose(350,370);
    assert.ok(await save.isEnabled(),'One additional row restores the planned margin');
    await page.getByRole('button',{name:'Repeat / reposition',exact:true}).click();
   }
   const vertical=page.getByRole('slider',{name:'Vertical position (mm)'});
   await vertical.fill('240');
   await expose();
   assert.equal(await page.getByTestId('femur-field-coverage').getAttribute('data-coverage'),'off-detector');
   assert.match(await page.getByTestId('femur-field-coverage').innerText(),/Opening the jaws cannot recover it/);
   assert.ok(await save.isDisabled());
   await page.getByRole('button',{name:'Repeat / reposition',exact:true}).click();
   await vertical.fill('105');
   await expose();
   assert.ok(await save.isEnabled());
   const second=await capture(inspect,key+'-distal-ray');
   if(original){
    assert.ok(first!==olderProximal,'Shared fitted skin must affect the matched proximal exposure');
    assert.notEqual(second,olderDistal,'Seating changes the acquired distal magnification');
   }
   assert.notEqual(first,second,'Changing patient position must change the acquired image');
   await save.click();
   assert.match(await saved.innerText(),/Both fields saved/);
   assert.equal(await capture(proximalImage),first);
   assert.equal(await capture(saved.getByLabel('Saved Distal (knee end) radiograph',{exact:true})),second);
   await page.getByRole('slider',{name:'Rotation (°)'}).fill('10');
   assert.equal(await saved.count(),0,'Do not compare saved images made with another axial rotation');
   assert.equal(await page.getByTestId('exposure-dock').getByRole('button',{name:'Accept image'}).count(),0);
   console.log('PASS',width,projection,'cutoff rejected, distinct images saved, closed reset, rotation invalidation');
  }
  if(original)for(const [region,projection] of [['Hip','AP'],['Knee','Lateral']]){
   async function all(url){
    await setup(url,region,projection);
    await eye();
    await expose();return capture(inspect);
   }
   assert.deepEqual(await all(base),await all(original),region+' acquisition must remain byte-exact');
  }
  assert.deepEqual(errors,[]);
  await page.close();
 }
}finally{await browser.close();}
