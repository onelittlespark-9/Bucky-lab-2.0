import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
const pl=JSON.parse(await fs.readFile('src/i18n/pl.json','utf8'));
const ids=['knee-rotation','knee-angle','knee-centring','wrist-rotation','wrist-centring','ankle-rotation','ankle-centring','ankle-lateral-heel','foot-dp-angle'];
const base=process.env.BUCKY_BASE_URL??'http://127.0.0.1:4173';
const server=process.env.BUCKY_BASE_URL?null:spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4173','--strictPort'],{stdio:'inherit'});
let browser;
try{
 for(let i=0;i<80;i++){try{if((await fetch(base)).ok)break}catch{}await new Promise(r=>setTimeout(r,250))}
 browser=process.env.BROWSER==='webkit'?await webkit.launch({headless:true}):await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,headless:true,args:['--disable-gpu','--no-sandbox']});
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:844},hasTouch:width===390,isMobile:width===390});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const activate=el=>width===390?el.tap():el.click();
  await page.goto(base+'/?lang=en');
  await activate(page.getByRole('button',{name:'Learning',exact:true}));
  await activate(page.locator('[data-learning-area="position-fix"]'));
  const root=page.locator('.position-fix'),live=page.getByTestId('position-fix-live'),worked=page.getByTestId('position-fix-worked');
  const bytes=el=>el.evaluate(c=>c.toDataURL()),sequence=el=>el.getAttribute('data-render');
  const hasFrame=async(test)=>page.waitForFunction(test=>Number(document.querySelector('[data-testid="'+test+'"]')?.dataset.render)>0,test,{timeout:90000});
  for(const id of ids){
   const select=page.getByLabel('Choose a positioning problem'),option=select.locator('option[value="'+id+'"]');
   await select.selectOption(id);await hasFrame('position-fix-live');
   const title=await option.innerText();assert.ok(pl[title]);
   assert.equal(await root.getByTestId('position-fix-landmark').count(),0);
   const getBody=()=>root.locator('p').evaluateAll(ps=>ps.slice(0,2).map(p=>p.lastChild?.textContent?.trim()));
   const [problem,watch]=await getBody();assert.ok(pl[problem]&&pl[watch]);
   await activate(root.getByRole('button',{name:'Check my correction',exact:true}));
   const feedback=root.locator('.position-fix-feedback');await feedback.waitFor();
   const enFeedback=await feedback.textContent();assert.ok(pl[enFeedback],enFeedback);
   await activate(root.getByRole('button',{name:'Show worked correction',exact:true}));await hasFrame('position-fix-worked');
   const enSteps=await root.locator('.position-fix-solution div > p').first().textContent();assert.ok(pl[enSteps]);
   const original=[await bytes(live),await bytes(worked)],seq=[await sequence(live),await sequence(worked)];
   assert.notEqual(original[0],original[1]);
   await page.getByLabel('Language',{exact:true}).selectOption('pl');
   const translated=root.locator('select').first();
   assert.equal(await translated.evaluate(e=>e.parentElement.firstChild.textContent.trim()),'Wybierz problem pozycjonowania');
   assert.equal(await translated.inputValue(),id);
   assert.equal(await translated.locator('option[value="'+id+'"]').innerText(),pl[title]);
   assert.deepEqual(await getBody(),[pl[problem],pl[watch]]);
   await root.getByText(pl[enSteps],{exact:true}).waitFor();
   assert.equal(await feedback.textContent(),pl[enFeedback]);
   assert.deepEqual([await bytes(live),await bytes(worked)],original,'Language must preserve both generated radiographs');
   assert.deepEqual([await sequence(live),await sequence(worked)],seq,'Language must not request a new acquisition');
   assert.equal(await page.locator('body').evaluate(el=>el.scrollWidth>el.clientWidth),false);
   if(id==='knee-rotation')assert.match(await root.locator('output[for="fix-rotation"]').innerText(),/16° rotacji do wewnątrz/);
   if(id==='knee-centring')assert.match(await feedback.innerText(),/poniżej środka pola/);
   if(id==='ankle-centring')assert.match(await root.getByTestId('position-fix-ankle-offset').innerText(),/mm w prawo/);
   if(id==='ankle-lateral-heel')assert.match(await root.getByTestId('position-fix-ankle-live-coverage').innerText(),/mm poza polem/);
   await page.getByLabel('Język',{exact:true}).selectOption('en');
   assert.equal(await feedback.textContent(),enFeedback);
   assert.deepEqual([await bytes(live),await bytes(worked)],original);
   console.log(width,id,'bilingual case, worked guidance, feedback and exact image bytes');
  }
  assert.deepEqual(errors,[]);await page.close();
 }
}finally{await browser?.close();server?.kill()}
