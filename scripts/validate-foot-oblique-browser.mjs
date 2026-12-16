import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {chromium,webkit} from 'playwright';
import {expectStarterCollimation,openCollimation} from './browser-collimation.mjs';

const wk=process.env.BROWSER==='webkit',port=wk?4206:4205,host='http://127.0.0.1:'+port;
const output=process.env.FOOT_OBLIQUE_EVIDENCE??'browser-artifacts';
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',String(port),'--strictPort','--bypass-lock','--outDir',process.env.FOOT_OBLIQUE_DIST??'dist'],{stdio:'inherit'});
let browser;
try{
 await mkdir(output,{recursive:true});
 let ready=false;
 for(let i=0;i<80&&!ready;i++){try{ready=(await fetch(host)).ok;}catch{}if(!ready)await new Promise(r=>setTimeout(r,250));}
 assert.ok(ready);
 browser=wk?await webkit.launch({headless:true}):await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-gpu','--disable-webgl']});
 for(const width of [390,1280]){
  const touch=width===390,errors=[];
  const page=await browser.newPage({viewport:{width,height:844},isMobile:touch,hasTouch:touch,deviceScaleFactor:1,reducedMotion:'reduce'});
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(host);
  await page.getByRole('button',{name:'Radiography',exact:true}).click();
  const exams=page.locator('.exam-selection');
  await exams.locator('.area-card').filter({has:page.getByText('Foot',{exact:true})}).click();
  await exams.locator('.area-card').filter({has:page.getByText('Oblique',{exact:true})}).click();
  await page.getByRole('button',{name:'Tube’s-eye only',exact:true}).click();
  const viewport=page.getByTestId('tube-eye-viewport'),eye=viewport.locator('canvas'),marker=page.getByTestId('foot-oblique-centring-guide');
  const wait=state=>viewport.locator('canvas[data-render-state="'+state+'"]').waitFor({timeout:45000});
  const centre=()=>marker.evaluate(e=>[parseFloat(e.style.left)*2.4,parseFloat(e.style.top)*3]);
  const guide=page.getByRole('switch',{name:'Show recommended area of interest'});
  await wait('positioning');await expectStarterCollimation(page);
  assert.equal(await marker.count(),0,'The section must not reveal the answer on entry');
  await guide.check();
  await marker.waitFor();
  const neutral=await centre();
  assert.ok(Math.abs(neutral[0]-118.975)<.2&&Math.abs(neutral[1]-159.746)<.2,'Guide must follow its source rather than the detector midpoint');
  await page.getByTestId('registered-detector').screenshot({path:output+'/oblique-foot-centre-'+(wk?'webkit':'chromium')+'-'+width+'.png'});
  await page.getByRole('slider',{name:/^Rotation/}).fill('15');
  await page.getByRole('slider',{name:/^Horizontal position/}).fill('24');
  await page.getByRole('slider',{name:/^Vertical position/}).fill('-28');
  await page.getByRole('slider',{name:'Room tube angle',exact:true}).fill('-10');
  const shifted=await centre();
  assert.ok(shifted[0]-neutral[0]>18&&shifted[1]-neutral[1]>35);
  assert.match(await page.getByTestId('recommended-aoi').innerText(),/EXTENDS OFF RECEPTOR/);
  await page.getByText('Part of the foot guide is outside the receptor.',{exact:false}).waitFor();
  // Fresh manual hides the guide and resets pose. Reproduce a centred
  // but tight field from the same native base, then assess independently.
  await page.getByRole('button',{name:'Start fresh manual attempt',exact:true}).click();
  assert.equal(await marker.count(),0);
  await openCollimation(page,70,70);
  await page.getByLabel('Horizontal centring (mm)',{exact:true}).fill(String(Math.round(neutral[0]-120)));
  await page.getByLabel('Vertical centring (mm)',{exact:true}).fill(String(Math.round(neutral[1]-150)));
  await page.getByTestId('sim-expose').click();await wait('exposed');
  assert.equal(await page.getByTestId('manual-exposure-critique').count(),0);
  const tone=await eye.evaluate(c=>[c.width,c.height,c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((n,i)=>i%4===0&&n>60)]);
  assert.deepEqual(tone,[240,300,true]);
  const submit=async()=>{
   await page.getByLabel('Image evidence and rationale',{exact:true}).fill('The collimation misses the hindfoot and forefoot even though the midfoot is centred.');
   await page.getByRole('region',{name:'Independent PLATECAANN review'}).getByRole('combobox').selectOption('Repeat with correction');
   await page.getByRole('button',{name:'Submit independent review'}).click();
  };
  await submit();
  const critique=await page.getByTestId('manual-exposure-critique').innerText();
  assert.match(critique,/third metatarsal base: 0\.0 mm horizontal, 0\.3 mm vertical/);
  const captured=Number(critique.match(/([\d.]+)% of the teaching target rectangle captured/)?.[1]);
  assert.ok(captured>0&&captured<20,'The centred but tight field cannot claim sufficient coverage');
  assert.equal(await marker.count(),0);
  assert.equal(await page.getByTestId('foot-oblique-off-receptor').count(),0);
  await page.getByRole('button',{name:'Repeat / reposition',exact:true}).click();
  await wait('positioning');
  await page.getByRole('slider',{name:/^Rotation/}).fill('15');
  await page.getByRole('slider',{name:/^Horizontal position/}).fill('24');
  await page.getByRole('slider',{name:/^Vertical position/}).fill('-28');
  await page.getByRole('slider',{name:'Room tube angle',exact:true}).fill('-10');
  await page.getByRole('slider',{name:'Room SID',exact:true}).fill('125');
  await page.getByLabel('Horizontal centring (mm)',{exact:true}).fill('0');
  await page.getByLabel('Vertical centring (mm)',{exact:true}).fill('0');
  await openCollimation(page);
  await page.getByTestId('sim-expose').click();await wait('exposed');
  const off=page.getByTestId('foot-oblique-off-receptor');
  assert.equal(await off.count(),0,'Do not reveal the reason before independent review');
  await submit();
  assert.match(await off.innerText(),/widening the field cannot recover it/);
  assert.match(await page.getByTestId('manual-exposure-critique').innerText(),/93\.6% of the teaching target rectangle captured/);
  assert.deepEqual(errors,[]);
  console.log(wk?'WebKit':'Chromium',width,{neutral,shifted,captured});
  await page.close();
 }
}finally{await browser?.close();server.kill();}
