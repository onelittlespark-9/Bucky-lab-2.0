import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {openCollimation} from './browser-collimation.mjs';

const before=process.env.MARKER_BASELINE_URL,after=process.env.MARKER_CANDIDATE_URL;
assert.ok(before&&after);
const browser=process.env.BROWSER==='webkit'?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-webgl','--disable-gpu']});
try {
 for(const width of [390,1280])for(const marked of [true,false]){
  const frames=[];
  for(const [candidate,url] of [[false,before],[true,after]]){
   const page=await browser.newPage({viewport:{width,height:844},isMobile:width===390,hasTouch:width===390,reducedMotion:'reduce'});
   try {
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(url);
    await page.getByRole('button',{name:'Radiography',exact:true}).click();
    await page.locator('.area-card').filter({hasText:'Elbow'}).first().click();
    await page.locator('.area-card').filter({has:page.getByText('AP',{exact:true})}).click();
    await page.getByRole('button',{name:'Tube’s-eye only',exact:true}).click();
    await page.getByRole('button',{name:'Manual exposure',exact:true}).click();
    const eye=page.getByTestId('tube-eye-viewport');
    await eye.locator('canvas[data-render-state="positioning"]').waitFor({timeout:45000});
    await page.getByText('Positioning adjustments',{exact:true}).click();
    await page.getByRole('slider',{name:/^Patient horizontal translation/}).fill('-80');
    await page.getByRole('slider',{name:/^Patient vertical translation/}).fill('-67');
    await page.getByLabel('Horizontal centring (mm)',{exact:true}).fill('-82');
    await page.getByLabel('Vertical centring (mm)',{exact:true}).fill('-65');
    await openCollimation(page,24,24);
    if(marked)await page.getByLabel('Left (L) marker on receptor',{exact:true}).selectOption('upper-left-inboard');
    await page.getByTestId('sim-expose').click();
    const acquired=eye.locator('canvas[data-render-state="exposed"]');
    await acquired.waitFor();
    assert.equal(await acquired.getAttribute('data-receptor-marker-samples'),marked?'72':'0');
    assert.equal(await page.getByTestId('detector-recorded-counts').count(),0);
    const gate=page.getByRole('region',{name:'Independent PLATECAANN review'});
    await page.getByLabel('Image evidence and rationale').fill('I checked the small test field on the image.');
    await gate.getByRole('combobox').selectOption('Seek advice or further projections');
    await gate.getByRole('button',{name:'Submit independent review'}).click();
    const review=page.getByTestId('manual-exposure-critique');
    await review.waitFor();
    assert.match(await review.innerText(),marked&&!candidate?/Low primary signal.*10\.1%/:/Low primary signal.*0\.0%/);
    if(marked&&candidate)assert.match(await page.getByTestId('marker-signal-exclusion').innerText(),/72 tissue pixels/);
    else assert.equal(await page.getByTestId('marker-signal-exclusion').count(),0);
    await page.getByTestId("detector-readout").locator("summary").click();
    const mean=Number(await page.getByTestId('detector-recorded-counts').innerText());
    assert.ok(Number.isFinite(mean)&&mean>0);
    frames.push({mean,png:await acquired.evaluate(c=>c.toDataURL())});
    assert.deepEqual(errors,[]);
   }finally{await page.close();}
  }
  assert.equal(frames[0].png,frames[1].png,'The review change must not edit the acquired image');
  if(marked)assert.ok(frames[1].mean>frames[0].mean+300);
  else assert.equal(frames[1].mean,frames[0].mean);
  console.log(width,marked?'marked':'unmarked',frames.map(x=>x.mean));
 }
}finally{await browser.close();}
