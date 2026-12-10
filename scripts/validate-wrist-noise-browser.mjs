import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
const useWebKit=process.env.BROWSER==='webkit';
const browser=useWebKit?await webkit.launch():await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox']});
try{
 for(const width of [390,1280]){
  const touch=width===390,errors=[],requests=[];
  const page=await browser.newPage({viewport:{width,height:844},hasTouch:touch,isMobile:touch});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>requests.push(new URL(r.url()).pathname));
  await page.goto(process.env.BASE_URL??'http://127.0.0.1:4173');
  const activate=target=>touch?target.tap():target.click();
  await activate(page.getByRole('button',{name:'Learning',exact:true}));
  await activate(page.locator('[data-learning-area="physics-course"]'));
  await activate(page.getByText('4 · From the patient to the image',{exact:true}));
  const work=page.getByRole('region',{name:'Worked case: Can more mAs fix a clipped wrist?'});
  const reveal=work.getByRole('button',{name:'Check answer and compare'});
  assert.ok(await reveal.isDisabled());
  assert.equal(await work.getByRole('img').count(),0);
  assert.ok(!requests.includes('/anatomy/regional/wrist.bin'));
  await activate(work.getByText('Less grain, and the missing anatomy comes back.',{exact:true}));
  if(touch){
   await page.route('**/anatomy/regional/wrist.bin',route=>route.abort(),{times:1});
   await activate(reveal);
   await work.getByText(/wrist source could not load/).waitFor();
   assert.equal(await work.getByRole('img').count(),0);
   await activate(work.getByRole('button',{name:'Retry wrist comparison'}));
  }else await activate(reveal);
  const result=work.getByTestId('wrist-noise-result');
  await result.waitFor({timeout:60000});
  assert.match(await result.innerText(),/Not quite/);
  await page.waitForFunction(()=>[...document.querySelectorAll('.wrist-noise-images canvas')].length===2&&
   [...document.querySelectorAll('.wrist-noise-images canvas')].every(c=>c.getContext('2d').getImageData(0,0,1,1).data[3]===255));
  const images=await result.getByRole('img').evaluateAll(canvases=>canvases.map(c=>{
   const ctx=c.getContext('2d'),get=(x,y)=>ctx.getImageData(x,y,1,1).data[0];
   return {url:c.toDataURL(),w:c.width,h:c.height,cut:[get(85,81),get(85,84)]};
  }));
  assert.equal(images.length,2);
  for(const img of images){assert.equal(img.w,180);assert.equal(img.h,240);assert.equal(img.cut[0],8);assert.ok(img.cut[1]>45);}
  assert.notEqual(images[0].url,images[1].url);
  const noise=(await result.locator('figcaption').allTextContents()).map(s=>Number(s.match(/Modelled noise: ([\d.]+)/)?.[1]));
  assert.ok(noise[0]>3*noise[1]&&noise[1]>0);
  assert.ok(requests.includes('/anatomy/regional/wrist.bin'));
  assert.ok(!requests.some(path=>path.startsWith('/cases/')));
  assert.ok(await work.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  if(process.env.WRIST_SHOT)await result.screenshot({path:process.env.WRIST_SHOT+'-'+width+'.png'});
  await activate(result.getByRole('button',{name:'Try another answer'}));
  assert.equal(await result.count(),0);
  assert.ok(await reveal.isDisabled());
  const fetched=requests.filter(x=>x.endsWith('wrist.bin')).length;
  await activate(work.getByText('Less grain, but the same anatomy is still cut off.',{exact:true}));
  await activate(reveal);
  await result.getByText('Correct.',{exact:true}).waitFor();
  assert.equal(requests.filter(x=>x.endsWith('wrist.bin')).length,fetched);
  assert.deepEqual(errors,[]);
  console.log(width+'px wrist noise case passed',noise);
  await page.close();
 }
}finally{await browser.close();}
