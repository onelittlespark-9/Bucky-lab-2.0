import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {openCollimation} from './browser-collimation.mjs';

const before=process.env.FOOT_BASELINE_URL,after=process.env.FOOT_CANDIDATE_URL;
assert.ok(before&&after,'Provide both built preview URLs');
const browser=process.env.BROWSER==='webkit'?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-gpu','--disable-webgl']});
try {
 for(const width of [390,1280]){
  const frames=[];
  for(const [candidate,url] of [[false,before],[true,after]]){
   const page=await browser.newPage({viewport:{width,height:844},isMobile:width===390,hasTouch:width===390,reducedMotion:'reduce'});
   try{
    const faults=[];page.on('pageerror',e=>faults.push(e.message));
    await page.goto(url);
    await page.getByRole('button',{name:'Radiography',exact:true}).click();
    const exams=page.locator('.exam-selection .area-card');
    await exams.filter({has:page.getByText('Foot',{exact:true})}).click();
    await exams.filter({has:page.getByText('Lateral',{exact:true})}).click();
    await page.getByRole('button',{name:'Tube’s-eye only',exact:true}).click();
    await page.getByRole('button',{name:'Manual exposure',exact:true}).click();
    const eye=page.getByTestId('tube-eye-viewport'),capture=eye.locator('canvas[data-render-state="exposed"]');
    const check=page.getByTestId('lateral-foot-coverage');
    const own=[];
    for(const [y,h,cy,heel,toes] of [[0,240,-12,'clipped','fits'],[0,300,0,'fits','fits'],[-30,300,0,'off-receptor','fits'],[30,300,0,'fits','off-receptor']]){
     await eye.locator('canvas[data-render-state="positioning"]').waitFor({timeout:45000});
     await page.getByRole('slider',{name:/^Vertical position/}).fill(String(y));
     await page.getByLabel('Vertical centring (mm)',{exact:true}).fill(String(cy));
     await openCollimation(page,240,h);
     await page.getByTestId('sim-expose').click();
     await capture.waitFor({timeout:45000});
     own.push(await capture.evaluate(c=>c.toDataURL()));
     assert.equal(await check.count(),0,'No assisted result before learner submits');
     await page.getByLabel('Image evidence and rationale').fill('I inspected both ends of the foot against the captured area.');
     await page.getByRole('region',{name:'Independent PLATECAANN review'}).getByRole('combobox').selectOption('Seek advice or further projections');
     await page.getByRole('button',{name:'Submit independent review'}).click();
     const critique=page.getByTestId('manual-exposure-critique');
     await critique.waitFor();
     if(candidate){
      assert.equal(await page.getByTestId('lateral-foot-heel-coverage').getAttribute('data-coverage'),heel);
      assert.equal(await page.getByTestId('lateral-foot-toes-coverage').getAttribute('data-coverage'),toes);
      assert.doesNotMatch(await critique.innerText(),/% of the teaching target rectangle captured/);
     }else if(Math.abs(y)===30){
      assert.match(await critique.innerText(),/100\.0% of the teaching target rectangle captured/);
     }
     await page.getByRole('button',{name:'Repeat / reposition',exact:true}).click();
    }
    assert.deepEqual(faults,[]);
    frames.push(own);
   }finally{await page.close();}
  }
  assert.deepEqual(frames[0],frames[1],'Critique must not change any acquired pixel');
  assert.notEqual(frames[1][0],frames[1][1],'Opening jaws produces a different exposure');
  console.log(width,'four lateral-foot exposures passed');
 }
}finally{await browser.close();}
