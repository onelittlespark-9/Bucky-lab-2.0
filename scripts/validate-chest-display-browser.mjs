import assert from 'node:assert/strict';
import {verifyPaRotationReview} from './browser-pa-rotation-review.mjs';
import {chromium,webkit} from 'playwright';
const browser=process.env.BROWSER==='webkit'?await webkit.launch():await chromium.launch({
 executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox'],
});
try{
 for(const width of [390,1280]){
  const touch=width===390,errors=[],requests=[];
  const page=await browser.newPage({viewport:{width,height:844},hasTouch:touch,isMobile:touch});
  const activate=target=>touch?target.tap():target.click();
  page.on('pageerror',e=>errors.push(e.message));
  const source='/anatomy/radregistry-chest/chest.meshpack.bin';
  page.on('request',r=>requests.push(new URL(r.url()).pathname));
  await page.goto(process.env.BASE_URL??'http://127.0.0.1:4173');
  await activate(page.getByRole('button',{name:'Learning',exact:true}));
  await activate(page.locator('[data-learning-area="physics-course"]'));
  await activate(page.getByText('4 · From the patient to the image',{exact:true}));
  const work=page.getByRole('region',{name:'Worked case: Can brightness tell you detector exposure?'});
  assert.equal(await work.getByRole('img').count(),0);
  assert.ok(!requests.includes(source),'Defer anatomy until the user requests the comparison');
  if(touch)await page.route('**'+source,r=>r.abort(),{times:1});
  await activate(work.getByRole('button',{name:'Show chest comparison'}));
  if(touch){
   await work.getByText(/chest source could not load/).waitFor();
   await activate(work.getByRole('button',{name:'Retry chest comparison'}));
  }
  await work.getByRole('img',{name:'Image B, simulated PA chest'}).waitFor({timeout:60000});
  await page.waitForFunction(()=>[...document.querySelectorAll('section[aria-labelledby="chest-display-title"] canvas')]
   .every(c=>c.getContext('2d').getImageData(0,0,1,1).data[3]===255));
  const summary=await work.getByRole('img').evaluateAll(cs=>cs.map(c=>{
   const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
   let sum=0;
   for(let i=0;i<data.length;i+=4)sum+=data[i];
   return {width:c.width,height:c.height,mean:4*sum/data.length,corner:data[0]};
  }));
  assert.equal(summary.length,2);
  assert.equal(summary[0].width,summary[1].width);
  assert.equal(summary[0].height,summary[1].height);
  assert.ok(summary[1].mean>summary[0].mean+15);
  assert.equal(await work.getByTestId('chest-display-result').count(),0);
  const check=work.getByRole('button',{name:'Check chest answer'});
  assert.ok(await check.isDisabled());
  await activate(work.getByText('B received more exposure because it looks brighter.',{exact:true}));
  await activate(check);
  const result=work.getByTestId('chest-display-result');
  await result.getByText('Not quite.',{exact:true}).waitFor();
  assert.match(await result.innerText(),/One acquisition, two displays:[\s\S]+simulated counts per sample/);
  if(process.env.CHEST_DISPLAY_SHOT){
   const pair=work.getByRole('group',{name:'Compare the two simulated chest images'});
   await pair.evaluate(e=>e.scrollIntoView({block:'center'}));
   await pair.screenshot({path:process.env.CHEST_DISPLAY_SHOT+'-'+width+'.png'});
  }
  const cached=requests.filter(p=>p===source).length;
  assert.ok(cached>0);
  await activate(work.getByRole('button',{name:'Try the comparison again'}));
  const start=work.getByRole('button',{name:'Show chest comparison'});
  await page.waitForFunction(()=>document.activeElement?.textContent?.trim()==='Show chest comparison');
  await activate(start);
  await activate(work.getByText('Neither. They are two displays of the same exposure.',{exact:true}));
  await activate(check);
  await result.getByText('Correct.',{exact:true}).waitFor();
  assert.equal(requests.filter(p=>p===source).length,cached);
  assert.ok(!requests.some(p=>p.startsWith('/cases/')||p.startsWith('/anatomy/registered-chest/')));
  assert.ok(await work.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  assert.deepEqual(errors,[]);
  console.log(width+'px PA chest display comparison passed',summary);
  await verifyPaRotationReview(page,process.env.BASE_URL??'http://127.0.0.1:4173');
  assert.deepEqual(errors,[]);
  console.log(width+'px answer-first PA rotation landmarks passed');
  await page.close();
 }
}finally{await browser.close();}
