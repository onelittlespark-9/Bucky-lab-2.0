import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium,webkit} from 'playwright';
import {openCollimation} from './browser-collimation.mjs';
const before=process.env.ELBOW_BASELINE_URL,after=process.env.ELBOW_CANDIDATE_URL;
assert.ok(before&&after);
const evidence=process.env.ELBOW_SUPPORT_EVIDENCE;
if(evidence)await mkdir(evidence,{recursive:true});
const browser=process.env.BROWSER==='webkit'?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-webgl','--disable-gpu']});
try {
 for(const width of [390,1280])for(const projection of ['AP','Lateral']){
  const frames=[];
  for(const [label,url] of [['before',before],['after',after]]){
   const page=await browser.newPage({viewport:{width,height:844},isMobile:width===390,hasTouch:width===390,reducedMotion:'reduce'});
   try{
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(url);
    await page.getByRole('button',{name:'Radiography',exact:true}).click();
    await page.locator('.area-card').filter({hasText:'Elbow'}).first().click();
    await page.locator('.area-card').filter({has:page.getByText(projection,{exact:true})}).click();
    const room=page.getByTestId('room-3d-canvas');
    await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>100,null,{timeout:45000});
    const views=[await room.evaluate(c=>c.toDataURL())];
    const support=await page.locator('.sim-workspace').getAttribute('data-elbow-support-mm');
    if(label==='after'&&projection==='AP')assert.ok(Math.abs(Number(support)+44.707)<.002);
    else assert.equal(support,null);
    if(evidence&&projection==='AP')await room.screenshot({path:evidence+'/room-'+label+'-'+width+'.png'});
    await page.getByRole('button',{name:'Tube’s-eye only',exact:true}).click();
    const eye=page.getByTestId('tube-eye-viewport');
    const optical=eye.locator('canvas[data-render-state="positioning"]');
    await optical.waitFor({timeout:45000});
    views.push(await optical.evaluate(c=>c.toDataURL()));
    await openCollimation(page,260,200);
    await page.getByTestId('sim-expose').click();
    const image=eye.locator('canvas[data-render-state="exposed"]');
    await image.waitFor({timeout:45000});
    const rays=await image.evaluate(c=>({png:c.toDataURL(),w:c.width,h:c.height,bright:c.getContext('2d').getImageData(0,0,c.width,c.height).data.filter((n,i)=>i%4===0&&n>60).length}));
    assert.deepEqual([rays.w,rays.h],[300,240]);
    assert.ok(rays.bright>4000);
    views.push(rays.png);
    if(evidence&&projection==='AP')await image.screenshot({path:evidence+'/image-'+label+'-'+width+'.png'});
    assert.deepEqual(errors,[]);
    frames.push(views);
   }finally{await page.close();}
  }
  if(projection==='AP')for(let i=0;i<3;i++)assert.notEqual(frames[0][i],frames[1][i]);
  // Room canvas may differ by time in the animated view. Tube-eye and
  // actual exposure are static at the fixed test settings.
  else assert.deepEqual(frames[0].slice(1),frames[1].slice(1));
  console.log(width,projection,'passed');
 }
}finally{await browser.close();}
