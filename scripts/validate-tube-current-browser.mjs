import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {chromium,webkit} from 'playwright';
import {openCollimation} from './browser-collimation.mjs';

const useWebKit=process.env.BROWSER==='webkit';
const browser=useWebKit?await webkit.launch():await chromium.launch({
 executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-webgl','--disable-gpu']
});
try{
 for(const width of [390,1280])for(const [region,view,label] of [['Chest','PA erect','Regional skeletal radiograph'],['Elbow','AP','Simulated skeletal radiograph']]){
  const page=await browser.newPage({viewport:{width,height:900},hasTouch:width===390,isMobile:width===390});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto(process.env.BUCKY_BASE_URL??'http://127.0.0.1:4173');
  await page.getByRole('button',{name:'Radiography',exact:true}).click();
  const exams=page.locator('.exam-selection');
  for(const name of [region,view])await exams.locator('.area-card').filter({has:page.getByText(name,{exact:true})}).click();
  const console=page.getByTestId('technique-console'),advanced=console.getByText('Advanced settings',{exact:true});
  const current=ma=>console.getByRole('button',{name:ma+' mA',exact:true,includeHidden:true});
  const expectTime=async ma=>{
   const mas=Number(await console.getByLabel('Technique mAs',{exact:true}).inputValue());
   const time=(1000*mas/ma).toFixed(1)+' ms';
   assert.ok((await console.getByText('Calculated exposure time',{exact:false}).innerText()).includes(time),time);
  };
  assert.equal(await current(200).isVisible(),false);
  for(const key of ['kVp','mAs'])assert.ok(await console.getByLabel('Technique '+key,{exact:true}).isVisible());
  await advanced.click();
  assert.equal(await current(200).getAttribute('aria-pressed'),'true');
  assert.ok(await current(200).isDisabled());
  await expectTime(200);
  await page.getByRole('button',{name:'Manual exposure',exact:true}).click();
  const initialKvp=await console.getByLabel('Technique kVp',{exact:true}).inputValue();
  const initialMas=await console.getByLabel('Technique mAs',{exact:true}).inputValue();
  for(const key of ['kVp','mAs'])assert.ok(await console.getByLabel('Technique '+key,{exact:true}).isEnabled());
  await current(500).click();
  assert.equal(await current(500).getAttribute('aria-pressed'),'true');
  await expectTime(500);
  assert.equal(await console.getByLabel('Technique kVp',{exact:true}).inputValue(),initialKvp);
  assert.equal(await console.getByLabel('Technique mAs',{exact:true}).inputValue(),initialMas);
  await page.getByRole('button',{name:'Preset exposure',exact:true}).click();
  const chosen=process.env.EXPECT_BASELINE==='1'?500:200;
  assert.equal(await current(chosen).getAttribute('aria-pressed'),'true',region+' preset current');
  assert.ok(await current(500).isDisabled());
  await expectTime(chosen);
  await advanced.click();
  assert.equal(await current(chosen).isVisible(),false);
  await openCollimation(page);
  await page.waitForFunction(()=>{const e=document.querySelector('[data-testid="sim-expose"]');return e instanceof HTMLButtonElement&&!e.disabled;},null,{timeout:90000});
  await page.getByTestId('sim-expose').click();
  const canvas=page.getByLabel(label,{exact:true});
  await canvas.waitFor();
  const pixels=await canvas.evaluate(c=>c.toDataURL());
  assert.ok(pixels.length>5000);
  assert.deepEqual(errors,[]);
  process.stdout.write(JSON.stringify({width,region,image:createHash('sha256').update(pixels).digest('hex')})+'\n');
  await page.close();
 }
}finally{await browser.close();}
