import {expectStarterCollimation,openCollimation} from './browser-collimation.mjs';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions.ts';
import {registeredDensityRegion} from '../src/core/registered-density-regions.ts';
const url='http://127.0.0.1:4173',server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4173','--strictPort'],{stdio:'inherit'});
let browser;
try{
 for(let i=0;i<80;i++){try{if((await fetch(url)).ok)break}catch{}await new Promise(r=>setTimeout(r,250))}
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-webgl','--disable-gpu']});
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,deviceScaleFactor:1,isMobile:true}),failures=[];
 await mkdir('browser-artifacts',{recursive:true});
 for(const p of RADIOGRAPHIC_POSITIONS){
  const errors=[];const record=e=>errors.push(String(e));page.on('pageerror',record);
  try{
   await page.goto(url);
   await page.getByRole('button',{name:'Radiography',exact:true}).click();
   const exams=page.locator('.exam-selection');
   await exams.locator('.area-card').filter({has:page.getByText(p.region,{exact:true})}).click();
   await exams.locator('.area-card').filter({has:page.getByText(p.projection,{exact:true})}).click();
   await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>0,null,{timeout:60000});
   const room=page.getByTestId('room-3d-canvas');
   assert.equal(await room.evaluate(c=>c.width),await room.evaluate(c=>2*Math.min(720,c.parentElement.clientWidth)),'3D room must sample edges above display resolution');
   if(registeredDensityRegion(p.region,p.projection)){
    assert.equal(await page.getByTestId('regional-workspace').getAttribute('data-room-context'),'same-source-exterior');
    assert.ok(Number(await page.getByTestId('room-3d-canvas').getAttribute('data-fitted-frame-padding-px'))>0);
   }
   if(p.region==='Chest'){
    const registered=/^(AP|PA)\b/i.test(p.projection);
    await page.waitForFunction(()=>document.querySelector('[data-testid="regional-workspace"]')?.getAttribute('data-anatomy-state')==='ready');
    assert.equal(await page.getByTestId('regional-workspace').getAttribute('data-anatomy-source'),registered?'radregistry-credited-candidate':'atlas');
    assert.equal(await page.getByTestId('chest-source-panel').count(),0);
   }
   await page.getByRole('button',{name:'Tube’s-eye only',exact:true}).click();
   const canvas=page.getByTestId('tube-eye-viewport').locator('canvas');
   await page.waitForFunction(()=>{const c=document.querySelector('[data-testid="tube-eye-viewport"] canvas');return c?.dataset.renderState==='positioning'&&Number(c.dataset.anatomyPixels)>0},null,{timeout:60000});
   const surface=Number(await canvas.getAttribute('data-anatomy-pixels'));
   // Bone-only acts as a mask, not an overlay: require visible changes
   // specifically on the bones when replacing opaque with translucent skin.
   const slider=page.getByLabel(p.region==='Elbow'?'Elbow skin opacity':'Skin opacity',{exact:true});
   assert.equal(await slider.inputValue(),'0.45',p.id+' should open with translucent skin');
   const capture=()=>canvas.evaluate(c=>c.toDataURL());
   const changed=old=>page.waitForFunction(old=>document.querySelector('[data-testid="tube-eye-viewport"] canvas').toDataURL()!==old,old);
   const layered=await capture();
   await page.getByRole('button',{name:'Show patient surface',exact:true}).click();
   await changed(layered);
   const solid=await capture();
   await page.getByRole('button',{name:'Show internal anatomy',exact:true}).click();
   await changed(solid);
   const landmarkPixels=await canvas.evaluate(async(c,{layered,solid})=>{
    const [a,b]=await Promise.all([layered,solid].map(async url=>createImageBitmap(await (await fetch(url)).blob())));
    const mask=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    const tmp=document.createElement('canvas');tmp.width=c.width;tmp.height=c.height;
    const ctx=tmp.getContext('2d');
    ctx.drawImage(a,0,0,c.width,c.height);const translucent=ctx.getImageData(0,0,c.width,c.height).data;ctx.clearRect(0,0,c.width,c.height);
    ctx.drawImage(b,0,0,c.width,c.height);const opaque=ctx.getImageData(0,0,c.width,c.height).data;
    let n=0;for(let i=0;i<mask.length;i+=4)if(mask[i+3]===255&&
     Math.max(Math.abs(opaque[i]-translucent[i]),Math.abs(opaque[i+1]-translucent[i+1]),Math.abs(opaque[i+2]-translucent[i+2]))>=16)n++;
    a.close();b.close();return n;
   },{layered,solid});
   assert.ok(landmarkPixels>50,p.id+' should visibly reveal bony detail; pixels='+landmarkPixels);
   await page.getByRole('button',{name:'Translucent skin',exact:true}).click();
   await page.waitForFunction(old=>document.querySelector('[data-testid="tube-eye-viewport"] canvas').toDataURL()===old,layered);

   const startingFace=p.id==='facial-om'?await canvas.evaluate(c=>c.toDataURL()):null;
   await expectStarterCollimation(page);
   if(p.region==='Forearm'){
    assert.equal(await page.getByLabel('Collimation width (mm)',{exact:true}).getAttribute('max'),'300');
    assert.equal(await page.getByLabel('Collimation height (mm)',{exact:true}).getAttribute('max'),'400');
    await page.getByRole('switch',{name:'Show recommended area of interest'}).check();
    const guide=page.getByTestId('recommended-aoi');
    assert.match(await guide.getAttribute('title'),/radius, ulna, proximal carpals and distal humerus/);
    const bounds=await guide.boundingBox(),aperture=await page.getByTestId('collimation-overlay').boundingBox();
    assert.ok(bounds.y>=aperture.y&&bounds.y+bounds.height<=aperture.y+aperture.height,'The guide must fit inside the visible physical aperture');
    await page.getByRole('switch',{name:'Show recommended area of interest'}).uncheck();
   }
   assert.equal(await page.getByTestId('collimation-overlay').getByRole('button').count(),0);
   await openCollimation(page);
   await page.getByTestId('sim-expose').click();
   await page.waitForFunction(()=>{const c=document.querySelector('[data-testid="tube-eye-viewport"] canvas');return c?.dataset.renderState==='exposed'},null,{timeout:60000});
   const attenuating=Number(await canvas.getAttribute('data-attenuating-pixels'));
   assert.ok(attenuating>0,'No attenuating anatomy in preset field');
   const range=await canvas.evaluate(c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let min=255,max=0;for(let i=0;i<d.length;i+=4){min=Math.min(min,d[i]);max=Math.max(max,d[i])}return max-min});
   assert.ok(range>10,'Radiograph lacks visible grayscale variation');
   if(p.id==='chest-lateral-erect'||p.id==='cspine-odontoid'||p.id==='pelvis-ap'){
    assert.match(await page.getByTestId('anatomy-limit').innerText(),/Positioning practice only/);
    const dock=page.getByTestId('exposure-dock');
    assert.match(await dock.getByRole('status').innerText(),/Positioning preview/);
    assert.equal(await dock.getByRole('button',{name:'Accept image'}).count(),0);
    await page.getByRole('button',{name:'Manual exposure',exact:true}).click();
    await expectStarterCollimation(page);
    await openCollimation(page);
    await page.getByTestId('sim-expose').click();
    await page.waitForFunction(()=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState==='exposed');
    assert.equal(await page.getByText('CRITICAL IMAGE ANALYSIS',{exact:true}).count(),0);
    assert.equal(await dock.getByRole('button',{name:'Accept image'}).count(),0);
   }else if(p.region==='Femur'){
    assert.match(await page.getByTestId('exposure-dock').getByRole('status').innerText(),/no whole-exam credit/);
    assert.equal(await page.getByTestId('exposure-dock').getByRole('button',{name:'Accept image'}).count(),0);
    assert.equal(await page.getByRole('button',{name:'Save this field'}).isEnabled(),true);
   }else{
    assert.equal(await page.getByTestId('exposure-dock').getByRole('button',{name:'Accept image'}).count(),1);
   }
   if(p.id==='facial-om'){
    const first=await canvas.evaluate(c=>c.toDataURL());
    const pitch=page.getByRole('slider',{name:'Head extension',exact:true});
    assert.equal(await pitch.inputValue(),'45','Use the planned starting head extension');
    await pitch.fill('0');
    await page.waitForFunction((first)=>{const c=document.querySelector('[data-testid="tube-eye-viewport"] canvas');return c?.dataset.renderState==='positioning'&&c.toDataURL()!==first},startingFace);
    await page.getByTestId('sim-expose').click();
    await page.waitForFunction(()=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState==='exposed',null,{timeout:60000});
    assert.notEqual(await canvas.evaluate(c=>c.toDataURL()),first,'Moving the skull must change a fresh exposure');
   }
   assert.deepEqual(errors,[]);
   console.log('PASS',p.id,{surface,landmarkPixels,attenuating,range});
  }catch(e){failures.push({projection:p.id,error:String(e),errors});await page.screenshot({path:'browser-artifacts/'+p.id+'-render-failure.png',fullPage:true,timeout:5000}).catch(()=>{});console.error('FAIL',p.id,String(e));}
  finally{page.off('pageerror',record)}
 }
 assert.deepEqual(failures,[],'Projection rendering failures');
 console.log('Validated all',RADIOGRAPHIC_POSITIONS.length,'projection workspaces. Functional nonblank check, not clinical image qualification.');
}finally{await browser?.close();server.kill()}
