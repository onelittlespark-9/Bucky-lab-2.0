import {chromium} from 'playwright';
import {expectClosedCollimation,openCollimation} from './browser-collimation.mjs';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-gpu']});
try{
 const reports=[];
 const views=['AP','Lateral'];
 const baseline=process.env.BASELINE_URL,candidate=process.env.CANDIDATE_URL;
 assert.ok(baseline&&candidate,'Set BASELINE_URL and CANDIDATE_URL to the exact builds');
 const out=process.env.ELBOW_CAPTURE_DIR;
 if(out)await mkdir(out,{recursive:true});
 for(const width of [390,1280])for(const [id,url] of [['baseline',baseline],['candidate',candidate]])for(const view of views){
  const page=await browser.newPage({viewport:{width,height:900},isMobile:width<500,hasTouch:width<500});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto(url);
  await page.getByRole('button',{name:'Radiography',exact:true}).click();
  await page.locator('.area-card').filter({hasText:'Elbow'}).first().click();
  await page.locator('.area-card').filter({has:page.getByText(view,{exact:true})}).click();
  const room=page.getByTestId('room-3d-canvas');
  await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>400);
  await page.getByRole('button',{name:'Focus anatomy',exact:true}).click();
  const skin=await room.evaluate(c=>{
   const ctx=c.getContext('2d'),{width:w,height:h}=c,p=ctx.getImageData(0,0,w,h).data;
   const good=i=>p[i]>90&&p[i]-p[i+1]>19&&p[i+1]-p[i+2]>9;
   let inside=0,rough=0;
   for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
    const i=4*(y*w+x),j=[i-4,i+4,i-4*w,i+4*w];
    if(!good(i)||!j.every(good))continue;
    inside++;if(Math.abs(p[i]-j.reduce((s,k)=>s+p[k],0)/4)>7)rough++;
   }
   return {inside,rough:rough/inside};
  });
  if(out)await room.screenshot({path:`${out}/${id}-${view}-${width}-room.png`});
  await page.getByRole('button',{name:'Room + tube’s-eye',exact:true}).click();
  await expectClosedCollimation(page);
  const eye=page.getByLabel('Articulated elbow skeletal surface');
  await page.waitForFunction(()=>Number(document.querySelector('[aria-label="Articulated elbow skeletal surface"]')?.dataset.anatomyPixels)>100);
  if(out)await eye.screenshot({path:`${out}/${id}-${view}-${width}-eye.png`});
  await openCollimation(page,260,200);
  await page.getByRole('button',{name:'Expose skeletal model'}).click();
  const detector=page.getByLabel('Simulated skeletal radiograph');
  await detector.waitFor();
  const rays=Number(await detector.getAttribute('data-attenuating-pixels'));
  assert.ok(rays>100);
  if(out)await detector.screenshot({path:`${out}/${id}-${view}-${width}-xray.png`});
  reports.push({width,id,view,skin,rays});
  assert.deepEqual(errors,[]);
  await page.close();
 }
 for(const d of reports.filter(v=>v.id==='candidate')){
  const a=reports.find(v=>v.id==='baseline'&&v.width===d.width&&v.view===d.view);
  assert.ok(d.skin.inside>5000&&d.skin.inside/a.skin.inside>.9&&d.skin.inside/a.skin.inside<1.1);
  assert.ok(d.skin.rough<a.skin.rough*.75,'Candidate must soften interior skin changes at each matched view');
  assert.ok(Math.abs(d.rays/a.rays-1)<.05,'Preserve broad field coverage of attenuating anatomy');
 }
 console.log(JSON.stringify(reports,null,2));
}finally{await browser.close();}
