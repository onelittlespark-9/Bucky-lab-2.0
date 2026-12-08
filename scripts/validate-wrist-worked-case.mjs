import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';

export async function validateWristWorkedCase(page, screenshot){
 const hub=page.locator('.learning-hub');
 const regions=hub.getByLabel('Anatomical region',{exact:true});
 const lessons=hub.getByLabel('Pathology',{exact:true});
 const panel=hub.getByRole('region',{name:'Distal radius: is the tilt real?'});
 await regions.selectOption('Upper limb');
 await lessons.selectOption('distal-radius-fracture');
 await panel.waitFor();
 const images=panel.locator('img');
 assert.equal(await images.count(),2);
 assert.deepEqual(await images.evaluateAll(async all=>Promise.all(all.map(async img=>{
  await img.decode();
  return [new URL(img.src).pathname,img.naturalWidth,img.naturalHeight];
 }))),[['/clinical-reference/wrist-lateral.jpg',559,1756],['/pathology/distal-radius-fracture.jpg',3465,2860]]);
 assert.equal(await panel.getByText(/from a different patient/).count(),1);
 assert.equal(await panel.getByRole('link',{name:'Original image',exact:true}).count(),2);
 assert.equal(await panel.getByRole('link',{name:'CC0 1.0',exact:true}).count(),1);
 assert.equal(await panel.getByRole('link',{name:'CC BY 3.0',exact:true}).count(),1);
 const markers=panel.locator('.wrist-worked-marker');
 const feedback=panel.locator('.wrist-worked-feedback');
 const submit=panel.getByRole('button',{name:'Check answer',exact:true});
 assert.ok(await submit.isDisabled());
 assert.equal(await markers.count(),0);
 assert.equal(await feedback.count(),0);
 await panel.getByRole('radio',{name:/same brightness/}).check();
 assert.equal(await feedback.count(),0,'Selecting an option does not reveal feedback until submitted');
 await submit.click();
 assert.match(await feedback.innerText(),/Not quite.*Brightness changes/s);
 assert.equal(await markers.count(),2);
 assert.ok(await panel.getByRole('link',{name:/Jensen et al/}).isVisible());
 await panel.getByRole('button',{name:'Hide image labels',exact:true}).click();
 assert.equal(await markers.count(),0);
 await panel.getByRole('button',{name:'Show image labels',exact:true}).click();
 assert.equal(await markers.count(),2);
 await panel.getByRole('button',{name:'Try again',exact:true}).click();
 assert.equal(await feedback.count(),0);
 assert.ok(await submit.isDisabled());
 await panel.getByRole('radio',{name:/comparably positioned/}).check();
 await submit.click();
 assert.match(await feedback.innerText(),/Correct.*Forearm rotation can change the measured tilt/s);
 const widths=await panel.locator('.wrist-worked-film').evaluateAll(films=>films.map(film=>film.getBoundingClientRect().width));
 assert.ok(widths.every(w=>w>100)&&Math.abs(widths[0]-widths[1])<=1);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 if(screenshot)await panel.screenshot({path:screenshot,style:'main > header {visibility:hidden}'});
 await regions.selectOption('All regions');
 await lessons.selectOption('pneumothorax');
 assert.equal(await panel.count(),0);
 await lessons.selectOption('distal-radius-fracture');
 assert.ok(await submit.isDisabled(),'Leaving the lesson clears the attempt');
 assert.equal(await feedback.count(),0);
 await lessons.selectOption('pneumothorax');
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const {chromium}=await import('playwright');
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox']});
 try{
  for(const width of [1440,390,320]){
   const page=await browser.newPage({viewport:{width,height:844},isMobile:width<600,hasTouch:width<600});
   const errors=[];page.on('pageerror',err=>errors.push(err.message));
   await page.goto(process.env.BASE_URL??'http://127.0.0.1:4173');
   await page.getByRole('button',{name:'Learning',exact:true}).click();
   await page.locator('[data-learning-area="pathology"]').click();
   await validateWristWorkedCase(page,process.env.WRIST_CAPTURE_DIR?process.env.WRIST_CAPTURE_DIR+'/wrist-'+width+'.png':undefined);
   assert.deepEqual(errors,[]);
   await page.close();
   console.log('Distal radius worked case passed at '+width+'px');
  }
 }finally{await browser.close();}
}
