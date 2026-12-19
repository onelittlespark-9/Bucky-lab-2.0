import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium,webkit} from 'playwright';
import {openCollimation} from './browser-collimation.mjs';

const before=process.env.HIP_BASELINE_URL,after=process.env.HIP_CANDIDATE_URL;
assert.ok(before&&after);
const proof=process.env.HIP_MARKER_EVIDENCE;
if(proof)await mkdir(proof,{recursive:true});
const browser=process.env.BROWSER==='webkit'?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-webgl','--disable-gpu']});
try{
 for(const width of [390,1280]){
  let original;
  for(const [candidate,url] of [[false,before],[true,after]]){
   const page=await browser.newPage({viewport:{width,height:844},isMobile:width===390,hasTouch:width===390,reducedMotion:'reduce'});
   try{
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(url);
    await page.getByRole('button',{name:'Radiography',exact:true}).click();
    await page.getByRole('button',{name:/^Hip\s+AP/}).click();
    await page.locator('.area-card').filter({has:page.getByText('AP',{exact:true})}).click();
    await page.getByRole('button',{name:'Tube’s-eye only',exact:true}).click();
    const detector=page.getByTestId('tube-eye-viewport');
    const setup=detector.locator('canvas[data-render-state="positioning"]');
    const acquired=detector.locator('canvas[data-render-state="exposed"]');
    const mark=page.getByTestId('hip-receptor-marker');
    const select=page.getByLabel('Side marker on receptor');
    const repeat=()=>page.getByRole('button',{name:'Repeat / reposition',exact:true}).click();
    const expose=async()=>{
     await page.getByTestId('sim-expose').click();
     await acquired.waitFor({timeout:45000});
     assert.equal(await mark.count(),0,'A setup overlay must never masquerade as the acquired marker');
    };
    await setup.waitFor({timeout:45000});
    if(candidate)assert.equal(await select.inputValue(),'');
    await openCollimation(page);await expose();
    const unmarked=await acquired.evaluate(c=>c.toDataURL());
    if(!candidate){original=unmarked;continue;}
    assert.equal(unmarked,original,'The opt-in marker leaves the default image unchanged');
    await repeat();await select.selectOption('L');
    const coords=await mark.locator('rect').evaluateAll(rs=>rs.map(r=>[r.getAttribute('x'),r.getAttribute('y')]));
    await page.getByRole('slider',{name:/^Horizontal position/}).fill('10');
    assert.deepEqual(await mark.locator('rect').evaluateAll(rs=>rs.map(r=>[r.getAttribute('x'),r.getAttribute('y')])),coords);
    await page.getByRole('slider',{name:/^Horizontal position/}).fill('0');
    await expose();
    assert.equal(await acquired.getAttribute('data-hip-marker-samples'),'72');
    await page.getByRole('button',{name:'Right hip',exact:true}).click();
    assert.equal(await select.inputValue(),'','Selecting other hip clears rather than relabels the previous marker');
    await select.selectOption('R');await openCollimation(page);await expose();
    assert.equal(await acquired.getAttribute('data-hip-marker-samples'),'112');
    assert.equal(await acquired.evaluate(c=>{
     const ctx=c.getContext('2d'),p=ctx.getImageData(179,58,10,16).data;
     return [...p].filter((v,i)=>i%4===0&&v>175).length;
    }),112,'R letter is bright in the real captured canvas');
    if(proof)await acquired.screenshot({path:proof+'/R-'+width+'.png'});
    await repeat();await openCollimation(page,240,240);
    await page.getByLabel('Vertical centring (mm)',{exact:true}).fill('33');await expose();
    assert.equal(await acquired.getAttribute('data-hip-marker-samples'),'72','Only the in-field part of R is acquired');
    await repeat();await openCollimation(page,64,64);
    await page.getByLabel('Vertical centring (mm)',{exact:true}).fill('0');await expose();
    assert.equal(await acquired.getAttribute('data-hip-marker-samples'),'0');
    await page.getByRole('button',{name:'Start fresh manual attempt',exact:true}).click();
    assert.equal(await select.inputValue(),'');
    assert.deepEqual(errors,[]);
    console.log(width,'unmarked / physical left and right / clipped / excluded / reset passed');
   }finally{await page.close();}
  }
 }
}finally{await browser.close();}
