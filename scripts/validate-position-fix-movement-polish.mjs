import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium,webkit} from 'playwright';
const isWebKit=process.env.BROWSER==='webkit';
const url='http://127.0.0.1:4201';
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4201','--strictPort','--bypass-lock'],{stdio:'inherit'});
let browser;
try{
 let ready=false;
 for(let i=0;i<100&&!ready;i++){try{ready=(await fetch(url)).ok;}catch{}if(!ready)await new Promise(r=>setTimeout(r,200));}
 assert.ok(ready,'Polish Position Fix preview failed to start at '+url);
 browser=await (isWebKit?webkit:chromium).launch(isWebKit?{headless:true}:{headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-gpu','--disable-webgl','--no-sandbox']});
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:900},hasTouch:width===390,isMobile:width===390});
  await page.goto(url);await page.getByRole('button',{name:'Learning',exact:true}).click();
  await page.getByRole('searchbox',{name:'Search learning topics'}).fill('Position Fix');await page.locator('[data-learning-area="position-fix"]').click();
  const live=page.getByTestId('position-fix-live'),image=()=>live.evaluate(c=>c.toDataURL());
  await page.waitForFunction(()=>Number(document.querySelector('[data-testid="position-fix-live"]')?.dataset.render)>0);
  const bytes=await image(),seq=await live.getAttribute('data-render');
  await page.locator('.app-language').selectOption('pl');
  assert.equal(await page.getByTestId('position-fix-mode-move').innerText(),'✥\nPrzesuń anatomię');
  await page.getByTestId('position-fix-mode-rotate').click();
  assert.match(await page.getByTestId('position-fix-mode-rotate').innerText(),/Obróć anatomię/);
  assert.match(await page.locator('.position-fix-mode-hint').innerText(),/Przeciągnij poziomo/);
  assert.equal(await image(),bytes);assert.equal(await live.getAttribute('data-render'),seq);
  await page.getByTestId('position-fix-original-view').click();
  assert.match(await page.getByTestId('position-fix-original-view').innerText(),/Błąd początkowy/);
  await page.waitForFunction(()=>Number(document.querySelector('[data-testid="position-fix-live"]')?.dataset.render)>0);
  assert.equal(await image(),bytes);
  await page.getByTestId('position-fix-current-view').click();
  assert.equal(await image(),bytes);assert.equal(await live.getAttribute('data-render'),seq);
  await page.locator('.app-language').selectOption('en');
  assert.match(await page.getByTestId('position-fix-mode-rotate').innerText(),/Rotate anatomy/);
  assert.equal(await image(),bytes);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  console.log(width,'Polish direct controls and image bytes preserved on language and baseline switches');
  await page.close();
 }
}finally{await browser?.close();server.kill();}
