import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {verifyHipLateralityReview} from './browser-hip-laterality-review.mjs';
const b=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-gpu']});
try{
 for(const width of [390,1280]){
  const p=await b.newPage({viewport:{width,height:900},isMobile:width===390,hasTouch:width===390});
  await p.goto(process.env.BASE_URL??'http://localhost:4230');
  await p.getByRole('button',{name:'Open learning hub'}).click();
  const hub=p.locator('.learning-hub');
  await hub.locator('[data-learning-area="reporting"]').click();
  await hub.getByRole('button',{name:'3. Knowledge check',exact:true}).click();
  for(let i=0;i<7;i++)await hub.getByRole('button',{name:'Skip to next image case'}).click();
  const c=await verifyHipLateralityReview(hub);
  assert.match(await c.innerText(),/Session score 2\/2/);
  await c.getByRole('button',{name:'Next image case'}).click();
  for(let i=0;i<7;i++)await hub.getByRole('button',{name:'Skip to next image case'}).click();
  assert.match(await c.innerText(),/Session score 2\/2/);
  assert.equal(await c.locator('[data-review-feedback]').count(),0);
  await p.close();
  console.log('AP hip laterality case passed',width);
 }
}finally{await b.close();}
