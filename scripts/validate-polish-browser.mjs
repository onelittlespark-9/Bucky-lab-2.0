import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
const port=4173,base=process.env.BUCKY_BASE_URL||'http://127.0.0.1:'+port;
const server=process.env.BUCKY_BASE_URL?null:spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',String(port),'--strictPort'],{stdio:'inherit'});
let browser;
try{
 for(let i=0;i<80;i++){try{if((await fetch(base)).ok)break}catch{}await new Promise(r=>setTimeout(r,250))}
 browser=process.env.BROWSER==='webkit'?await webkit.launch({headless:true}):await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,headless:true,args:['--disable-webgl','--disable-gpu']});
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:844},hasTouch:width===390,isMobile:width===390});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto(base+'/?lang=en');
  await page.getByRole('heading',{name:'Practice dashboard',exact:true}).waitFor();
  await page.getByLabel('Language',{exact:true}).selectOption('pl');
  await page.getByRole('heading',{name:'Pulpit ćwiczeń',exact:true}).waitFor();
  assert.equal(await page.locator('html').getAttribute('lang'),'pl');
  assert.equal(new URL(page.url()).searchParams.get('lang'),'pl');
  await page.getByRole('button',{name:'Radiografia',exact:true}).click();
  await page.getByRole('heading',{name:'Wybierz badanie',exact:true}).waitFor();
  await page.getByPlaceholder('Na przykład klatka piersiowa lub łokieć').fill('łokieć');
  await page.getByRole('button').filter({hasText:'Łokieć'}).first().click();
  await page.getByRole('heading',{name:'Projekcje: Łokieć',exact:true}).waitFor();
  await page.locator('.area-card').filter({has:page.getByText('AP',{exact:true})}).click();
  await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>100,null,{timeout:45000});
  const w=page.getByLabel('Szerokość pola kolimacji (mm)',{exact:true}),h=page.getByLabel('Wysokość pola kolimacji (mm)',{exact:true});
  await w.fill('200');await h.fill('200');
  await page.getByTestId('sim-expose').click();
  const acquired=page.getByLabel('Symulowane zdjęcie RTG kości',{exact:true});
  await acquired.waitFor({timeout:45000});
  const before=await acquired.evaluate(canvas=>canvas.toDataURL());
  await page.getByLabel('Język',{exact:true}).selectOption('en');
  const same=page.getByLabel('Simulated skeletal radiograph',{exact:true});
  await same.waitFor();
  assert.equal(await same.evaluate(canvas=>canvas.toDataURL()),before,'Changing language must not reset or modify acquired pixels');
  await page.getByLabel('Language',{exact:true}).selectOption('pl');
  await acquired.waitFor();
  assert.equal(await acquired.evaluate(canvas=>canvas.toDataURL()),before);
  assert.equal(await page.locator('body').evaluate(el=>el.scrollWidth>el.clientWidth),false,'No horizontal overflow');
  await page.getByRole('button',{name:'Nauka',exact:true}).click();
  await page.getByRole('heading',{name:'Wybierz obszar nauki'}).waitFor();
  await page.getByPlaceholder('Anatomia, ekspozycja, pozycjonowanie…').fill('korekta');
  await page.getByRole('button').filter({hasText:'Korekta pozycjonowania'}).click();
  await page.getByRole('heading',{name:'Korekta pozycjonowania',exact:true}).first().waitFor();
  await page.getByLabel('Język',{exact:true}).selectOption('en');
  await page.getByRole('button',{name:'Dashboard',exact:true}).click();
  await page.getByRole('heading',{name:'Practice dashboard',exact:true}).waitFor();
  assert.equal(await page.locator('html').getAttribute('lang'),'en');
  assert.deepEqual(errors,[]);
  console.log('English/Polish navigation, exam search, matched AP elbow pixels, learning search:',width);
  await page.close();
 }
}finally{await browser?.close();server?.kill()}
