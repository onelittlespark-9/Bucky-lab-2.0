import assert from 'node:assert/strict';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {chromium,webkit} from 'playwright';
import {expectStarterCollimation,openCollimation} from './browser-collimation.mjs';

const url=process.env.BUCKY_BASE_URL??'http://127.0.0.1:4177';
const lowerLeg=process.argv.includes('--lower-leg');
const foot=process.argv.includes('--foot');
const hand=process.argv.includes('--hand');
const wrist=process.argv.includes('--wrist');
const forearm=process.argv.includes('--forearm');
const optical=process.argv.includes('--optical');
const changed=optical?'skin':forearm?'forearm':wrist?'wrist':hand?'hand':foot?'foot':lowerLeg?'tibia-fibula':'knee';
const output=process.env.SURFACE_EVIDENCE_DIR??process.env.KNEE_EVIDENCE_DIR??'/tmp/'+changed+'-browser';
const baseline=process.env.SURFACE_BASELINE_DIR??process.env.KNEE_BASELINE_DIR;
const cases=optical?[['Chest','PA erect',[0]],['Abdomen','AP supine',[0]],['Facial bones','Occipito-mental',[0]],['Forearm','AP',[0]],['Femur','AP',[0]],['Foot','DP',[0]]]:forearm?[['Forearm','AP',[0,15,-15]],['Forearm','Lateral',[0,15,-15]],['Hand','PA',[0]],['Wrist','PA',[0]],['Wrist','Lateral',[0]]]:wrist?[['Wrist','PA',[0,20,-20]],['Wrist','Lateral',[0,20,-20]],['Hand','PA',[0]],['Forearm','AP',[0]]]:hand?[['Hand','PA',[0,20]],['Hand','Oblique',[0,20]],['Wrist','PA',[0]],['Wrist','Lateral',[0]],['Forearm','AP',[0]]]:foot?[['Foot','DP',[0]],['Foot','Oblique',[0]],['Foot','Lateral',[0]],['Ankle','Lateral',[0]],['Tibia/fibula','Lateral',[0]]]:lowerLeg?[['Tibia/fibula','AP',[0]],['Tibia/fibula','Lateral',[0]],['Knee','Lateral',[25]],['Ankle','Lateral',[0]]]:
 [['Knee','AP',[0]],['Knee','Lateral',[25,0]],['Ankle','Lateral',[0]],['Tibia/fibula','Lateral',[0]]];
const browser=process.env.BROWSER==='webkit'?await webkit.launch():await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-gpu']});
await mkdir(output,{recursive:true});
const captures={};
try{
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:850},isMobile:width===390,hasTouch:width===390,deviceScaleFactor:1,reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  async function capture(canvas,id){
   const png=Buffer.from((await canvas.evaluate(c=>c.toDataURL())).split(',')[1],'base64');
   await writeFile(output+'/'+id+'.png',png);
   captures[id]=createHash('sha256').update(png).digest('hex');
  }
  for(const [region,projection,angles] of cases){
   await page.goto(url);
   await page.getByRole('button',{name:'Radiography',exact:true}).click();
   const exams=page.locator('.exam-selection');
   await exams.locator('.area-card').filter({has:page.getByText(region,{exact:true})}).click();
   await exams.locator('.area-card').filter({has:page.getByText(projection,{exact:true})}).click();
   await page.waitForFunction(()=>document.querySelector('[data-testid="regional-workspace"]')?.dataset.anatomyState==='ready');
   await expectStarterCollimation(page);
   const room=page.getByTestId('room-3d-canvas');
   const eye=page.getByTestId('tube-eye-viewport').locator('canvas');
   const states=[];
   for(const angle of angles){
    if(region==='Knee'||region==='Hand'||(wrist&&region==='Wrist'))await page.getByRole('slider',{name:'Regional joint flexion'}).fill(String(angle));
    if(hand&&region==='Hand'&&projection==='Oblique'&&angle===20)await page.getByRole('slider',{name:'Horizontal position (mm)'}).fill('-5');
    if(forearm&&region==='Forearm')await page.getByRole('slider',{name:'Rotation (°)'}).fill(String(angle));
    const id=[width,region.toLowerCase().replace('/','-'),projection.toLowerCase(),angle].join('-');
    await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>0);
    await capture(room,id+'-room');
    await page.getByRole('button',{name:'Tube’s-eye only',exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState==='positioning');
    await capture(eye,id+'-eye');
    await openCollimation(page);
    await page.getByTestId('sim-expose').click();
    await page.waitForFunction(()=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState==='exposed');
    assert.ok(Number(await eye.getAttribute('data-attenuating-pixels'))>1000);
    await capture(eye,id+'-xray');
    states.push(captures[id+'-xray']);
    if(angles.length>states.length){
     // A fresh setup repeats the same technique and deterministic noise seed.
     await page.reload();
     await page.getByRole('button',{name:'Radiography',exact:true}).click();
     await exams.locator('.area-card').filter({has:page.getByText(region,{exact:true})}).click();
     await exams.locator('.area-card').filter({has:page.getByText(projection,{exact:true})}).click();
     await page.waitForFunction(()=>document.querySelector('[data-testid="regional-workspace"]')?.dataset.anatomyState==='ready');
     await expectStarterCollimation(page);
    }
   }
   if(angles.length>1)assert.equal(new Set(states).size,angles.length,'Each tested pose must change the acquired X-ray');
  }
  assert.deepEqual(errors,[]);
  await page.close();
 }
 if(baseline){
  const control=JSON.parse(await readFile(baseline+'/manifest.json','utf8'));
  assert.deepEqual(Object.keys(captures),Object.keys(control));
  for(const [id,hash] of Object.entries(captures)){
   if(optical)assert[id.endsWith('-xray')?'equal':'notEqual'](hash,control[id],id+' must preserve exposure and change only optical render');
   else if(id.includes('-'+changed+'-'))assert.notEqual(hash,control[id],id+' must reflect the actual changed patient mesh');
   else assert.equal(hash,control[id],id+' must remain byte-exact');
  }
 }
 await writeFile(output+'/manifest.json',JSON.stringify(captures,null,2)+'\n');
 console.log(changed+' projections, with neighbouring controls, checked at 390 and 1280 px.');
}finally{await browser.close();}
