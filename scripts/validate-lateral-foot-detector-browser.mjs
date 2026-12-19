import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium,webkit} from 'playwright';
import {openCollimation} from './browser-collimation.mjs';

const before=process.env.FOOT_BASELINE_URL,after=process.env.FOOT_CANDIDATE_URL;
assert.ok(before&&after,'Provide both built preview URLs');
const output=process.env.FOOT_EVIDENCE_DIR;
if(output)await mkdir(output,{recursive:true});
const browser=process.env.BROWSER==='webkit'?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-gpu','--disable-webgl']});
try{
 for(const width of [390,1280])for(const view of ['Lateral','DP','Oblique']){
  const frames=[];
  for(const [label,url] of [['before',before],['after',after]]){
   const page=await browser.newPage({viewport:{width,height:844},isMobile:width===390,hasTouch:width===390,reducedMotion:'reduce'});
   try{
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(url);
    await page.getByRole('button',{name:'Radiography',exact:true}).click();
    const exams=page.locator('.exam-selection .area-card');
    await exams.filter({has:page.getByText('Foot',{exact:true})}).click();
    await exams.filter({has:page.getByText(view,{exact:true})}).click();
    await page.getByRole('button',{name:'Tube’s-eye only',exact:true}).click();
    const eye=page.getByTestId('tube-eye-viewport');
    await eye.locator('canvas[data-render-state="positioning"]').waitFor({timeout:45000});
    await openCollimation(page,220,260);
    await page.getByTestId('sim-expose').click();
    const canvas=eye.locator('canvas[data-render-state="exposed"]');
    await canvas.waitFor({timeout:45000});
    const data=await canvas.evaluate(c=>({w:c.width,h:c.height,p:Array.from(c.getContext('2d').getImageData(0,0,c.width,c.height).data.filter((_,i)=>i%4===0))}));
    assert.deepEqual([data.w,data.h],[240,300]);
    assert.ok(data.p.filter(x=>x>60).length>3000);
    for(let y=0;y<300;y++)for(let x=0;x<240;x++)if(y<20||y>=280||x<10||x>=230)assert.equal(data.p[y*240+x],8,'Unexposed pixels remain untouched');
    assert.deepEqual(errors,[]);
    frames.push(data.p);
    if(output&&view==='Lateral')await canvas.screenshot({path:output+'/'+label+'-'+width+'.png'});
   }finally{await page.close();}
  }
  if(view==='Lateral')assert.ok(frames[0].filter((x,i)=>Math.abs(x-frames[1][i])>=4).length>1500);
  else assert.deepEqual(frames[0],frames[1],view+' must remain byte-identical');
  console.log(width,view,'passed');
 }
}finally{await browser.close();}
