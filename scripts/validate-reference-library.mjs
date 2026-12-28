// Run against a built Vite preview. Covers the learning and examination entry flows.
import assert from 'node:assert/strict';
import {verifyHipLateralityReview} from './browser-hip-laterality-review.mjs';
import {verifyPaFieldReview} from './browser-pa-field-review.mjs';
import {readFileSync} from 'node:fs';
import {validateWristWorkedCase} from './validate-wrist-worked-case.mjs';
import {checkPelvisFraming} from './browser-pelvis-framing.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'playwright');
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox']});
try{
 for(const viewport of [{width:1440,height:1000},{width:390,height:844}]){
  const page=await browser.newPage({viewport});
  const errors=[], anatomyRequests=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(/\/cases\/|\.glb|\/references\//.test(r.url()))anatomyRequests.push(r.url())});
  const volumeRequests=[];page.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/cases/'))volumeRequests.push(r.url())});
  await page.goto(process.env.BASE_URL??'http://127.0.0.1:4173');
  assert.equal(await page.getByRole('button',{name:'CT',exact:true}).count(),0);
  assert.equal(await page.getByRole('button',{name:'Enter CT',exact:true}).count(),0);
  assert.equal(await page.getByTestId('accepted-projection-count').innerText(),'0/38');
  await page.getByRole('button',{name:'Browse anatomy atlas'}).click();
  await page.getByRole('heading',{name:'Radiographic anatomy',exact:true}).first().waitFor();
  await page.getByRole('button',{name:'Dashboard',exact:true}).click();
  await page.getByRole('button',{name:'Open learning hub'}).click();
  const hub=page.locator('.learning-hub');
  const expectedLearningAreas=['anatomy','curriculum','exposure','pathology','physics','physics-course','position-fix','positioning','reference','reporting','room'];
  const areaIds=()=>hub.locator('[data-learning-area]').evaluateAll(cards=>cards.map(card=>card.dataset.learningArea).sort());
  assert.deepEqual(await areaIds(),expectedLearningAreas);
  assert.equal(await hub.locator('.learning-card-preview').count(),expectedLearningAreas.length);
  assert.equal(await hub.locator('.learning-topic-group').count(),4);
  await hub.getByRole('searchbox',{name:'Search learning topics'}).fill('no-matching-topic');
  assert.equal(await hub.locator('.area-card').count(),0);
  await hub.getByRole('searchbox',{name:'Search learning topics'}).fill('');
  assert.deepEqual(await areaIds(),expectedLearningAreas);
  for(const image of await hub.locator('.learning-card-preview').all()){
    await image.scrollIntoViewIfNeeded();
    await image.evaluate(async img=>{if(!img.complete)await new Promise((ok,bad)=>{img.addEventListener('load',ok,{once:true});img.addEventListener('error',bad,{once:true});});if(img.naturalWidth===0)throw Error(`Missing learning card: ${img.src}`);});
  }
  assert.equal(await hub.locator('article, .exposure-library').count(),0);
  const topics=await hub.locator('.area-card').evaluateAll(cards=>cards.map(card=>({id:card.dataset.learningArea,title:card.querySelector('strong').textContent})));
  for(const {id,title} of topics){
   await hub.getByRole('button',{name:title,exact:false}).click();
   assert.equal(await hub.locator('h1').innerText(),title);
   assert.equal(await hub.locator('canvas:not(.recon-figure canvas):not([data-testid="position-fix-live"]), .reference-patient').count(),0);
   if(id==='position-fix'){
    const live=hub.getByTestId('position-fix-live');
    await live.waitFor();
    await page.waitForFunction(()=>Number(document.querySelector('[data-testid="position-fix-live"]')?.dataset.render)>0);
    assert.equal(await live.count(),1);
    const exercises=await hub.getByLabel('Choose a positioning problem').locator('option').evaluateAll(options=>options.map(option=>option.value));
    assert.deepEqual(exercises,['knee-rotation','knee-angle','knee-centring','wrist-rotation','wrist-centring','ankle-rotation','ankle-centring','ankle-lateral-heel','foot-dp-angle']);
    const problems=hub.getByLabel('Choose a positioning problem');
    assert.equal(await problems.locator('option').count(),9);
    assert.equal(await problems.getByRole('option',{name:'Lateral ankle: heel clipped',exact:true}).count(),1);
    assert.equal(await problems.getByRole('option',{name:'DP foot: midfoot overlap',exact:true}).count(),1);
    assert.equal(await hub.getByTestId('position-fix-worked').count(),0);
    assert.ok(await live.evaluate(c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===0&&v>100)),'Position Fix must render actual visible detail');
   }else assert.equal(await hub.getByTestId('position-fix-live').count(),0);
   if(id!=='pathology'&&id!=='curriculum'&&id!=='physics-course'&&id!=='position-fix'){const visual=hub.getByRole('region',{name:'Understand through visual examples'});assert.equal(await visual.count(),1);const toggle=visual.getByRole('button',{name:'Show comparison'}).first();await toggle.click();assert.equal(await visual.getByRole('button',{name:'Show reference'}).count(),1);await visual.getByRole('button',{name:'Show reference'}).click();}
   if(title==='X-ray physics' || title==='Exposure factors' || title==='Room setup' || title==='Image critique & reporting'){
    assert.equal(await hub.locator('.learning-example--clinical').count(),2);
    const srcs=await hub.locator('.learning-example-image').evaluateAll(nodes=>nodes.map(el=>new URL(el.src).pathname));
    assert.ok(srcs.every(src=>src.startsWith('/clinical-reference/')),title+' must use sourced/derived imaging');
    assert.equal(await hub.locator('.learning-clinical-credit a').count(),2);
   }
   if(id==='reporting'){
    const worked=hub.locator('[data-review-case="worked-elbow"]');
    const frame=worked.locator('[data-recon="elbow-clipped"][data-state="ready"] canvas');
    await frame.waitFor();
    assert.ok(await frame.evaluate(el=>{const {width:w,height:h}=el;
      const rgba=el.getContext('2d').getImageData(0,0,w,h).data;
      return rgba[(Math.round(h/2)*w+195)*4] < 15 && rgba.some((v,i)=>i%4===0&&v>100);
    }),'Clipped elbow must contain anatomy within, and masking beyond, its field edge');
    assert.equal(await worked.getByRole('button',{name:'Submit review'}).isDisabled(),true);
    assert.equal(await worked.locator('[data-review-feedback]').count(),0);
    assert.equal(await worked.getByRole('button',{name:'Show simulator comparison'}).count(),0);
    if(process.env.RECON_CAPTURE_DIR) await frame.screenshot({path:process.env.RECON_CAPTURE_DIR+'/worked-elbow-clipped.png'});
    await worked.getByRole('radio').nth(1).check();
    await worked.getByRole('button',{name:'Submit review'}).click();
    assert.equal(await worked.locator('.platecaann-steps dt').count(),10);
    assert.match(await worked.locator('[data-review-feedback]').innerText(),/Correct/);
    await worked.getByRole('button',{name:'Show simulator comparison'}).click();
    const completeElbow=worked.locator('[data-recon="elbow-lateral"][data-state="ready"] canvas');
    await completeElbow.waitFor();
    if(process.env.RECON_CAPTURE_DIR) await completeElbow.screenshot({path:process.env.RECON_CAPTURE_DIR+'/worked-elbow-reference.png'});
    await worked.getByRole('button',{name:'Show clinical reference'}).click();
    const clinical=worked.getByRole('img',{name:'Published lateral elbow'});
    await clinical.evaluate(async img=>{await img.decode();if(!img.naturalWidth)throw Error('Clinical reference did not render');});
    await hub.getByRole('button',{name:'3. Knowledge check',exact:true}).click();
    await checkPelvisFraming(hub);
    const first=hub.locator('[data-review-case="chest-bases"]');
    const clipped=first.locator('[data-review-primary] [data-recon="chest-clipped"][data-state="ready"] canvas');
    await clipped.waitFor();
    if(process.env.RECON_CAPTURE_DIR) await clipped.screenshot({path:process.env.RECON_CAPTURE_DIR+'/chest-clipped.png'});
    await first.getByRole('radio').nth(0).check();
    assert.equal(await first.getByRole('button',{name:'Submit review'}).isDisabled(),true);
    await first.getByRole('radio').nth(5).check();
    await first.getByRole('button',{name:'Submit review'}).click();
    assert.match(await first.innerText(),/Session score 2\/2/);
    await first.getByRole('button',{name:'Show simulator comparison'}).click();
    const completeChest=first.locator('[data-recon="chest-pa"][data-state="ready"] canvas');
    await completeChest.waitFor();
    const normalPA=await completeChest.evaluate(c=>c.toDataURL());
    if(process.env.RECON_CAPTURE_DIR) await completeChest.screenshot({path:process.env.RECON_CAPTURE_DIR+'/chest-reference.png'});
    assert.notEqual(await clipped.evaluate(c=>c.toDataURL()),await completeChest.evaluate(c=>c.toDataURL()),'A corrected acquisition must change the reconstruction');
    await first.getByRole('button',{name:'Next image case'}).click();
    const second=hub.locator('[data-review-case="elbow-second-view"]');
    await second.locator('[data-state="ready"] canvas').waitFor();
    assert.equal(await second.locator('[data-review-feedback]').count(),0);
    assert.equal(await second.getByRole('radio',{checked:true}).count(),0);
    assert.match(await second.innerText(),/Session score 2\/2/);
    await second.getByRole('button',{name:'Skip to next image case'}).click();
    const third=hub.locator('[data-review-case="chest-adequacy"]');
    await third.locator('[data-state="ready"] canvas').waitFor();
    await third.getByRole('button',{name:'Read image description'}).click();
    assert.match(await third.innerText(),/Both lung apices/);
    assert.ok(await third.evaluate(el=>el.getBoundingClientRect().right<=window.innerWidth),'Review must fit on mobile without horizontal scrolling');
    await third.getByRole('button',{name:'Skip to next image case'}).click();
    const abdomen=hub.locator('[data-review-case="abdomen-field"]');
    const actual=abdomen.locator('[data-review-primary] [data-recon="abdomen-lateral-cutoff"][data-state="ready"] canvas');
    await actual.waitFor();
    assert.match(await abdomen.innerText(),/Case 4 of 8/);
    assert.equal(await abdomen.locator('[data-review-feedback], [data-evidence], [data-comparison-cue]').count(),0);
    assert.equal(await abdomen.getByRole('button',{name:'Show simulator comparison'}).count(),0);
    assert.equal(await abdomen.getByRole('button',{name:'Submit review'}).isDisabled(),true);
    await abdomen.getByRole('radio').nth(1).check();
    assert.equal(await abdomen.getByRole('button',{name:'Submit review'}).isDisabled(),true);
    await abdomen.getByRole('radio').nth(4).check();
    await abdomen.getByRole('button',{name:'Submit review'}).click();
    assert.match(await abdomen.innerText(),/Session score 3\/4/);
    assert.match(await abdomen.locator('[data-review-feedback]').innerText(),/Not quite/);
    assert.match(await abdomen.getByRole('link',{name:/Royal College of Radiologists/}).getAttribute('href'),/rcr\.ac\.uk/);
    await abdomen.getByRole('button',{name:'Show simulator comparison'}).click();
    const restored=abdomen.locator('[data-recon="abdomen-wide-field"][data-state="ready"] canvas');
    await restored.waitFor();
    assert.match(await abdomen.locator('[data-comparison-cue]').innerText(),/only one beam edge opens/);
    assert.equal(await abdomen.locator('[data-evidence]').count(),2);
    assert.equal(await abdomen.locator('[data-review-primary] [data-evidence]').count(),0);
    assert.equal(await abdomen.locator('[data-evidence="edge"] line').getAttribute('x1'),'25');
    for(const [image,open] of [[actual,false],[restored,true]]){
     const p=await image.evaluate(c=>{
      const {width,height}=c,px=c.getContext('2d').getImageData(0,0,width,height).data;
      let left=0,central=0;
      for(let y=100;y<340;y++)for(let x=0;x<width;x++){
       if(x>=8&&x<77&&px[(y*width+x)*4]>60)left++;
       if(x>=120&&x<300&&px[(y*width+x)*4]>60)central++;
      }
      return {width,height,left,central};
     });
     assert.deepEqual([p.width,p.height],[350,430]);
     assert.ok(p.central>11000,'Both images retain central anatomy');
     assert.ok(open?p.left>12000:p.left===0,'Lateral jaw must restore actual detector anatomy, not an overlay');
    }
    if(process.env.RECON_CAPTURE_DIR) await abdomen.locator('.recon-pair').screenshot({path:process.env.RECON_CAPTURE_DIR+'/abdomen-field-review.png'});
    await abdomen.getByRole('button',{name:'Next image case'}).click();
    const chestLower=await verifyPaFieldReview(hub,process.env.RECON_CAPTURE_DIR&&process.env.RECON_CAPTURE_DIR+'/pa-chest-lower-field.png');
    assert.match(await chestLower.innerText(),/Case 5 of 8/);
    assert.match(await chestLower.innerText(),/Session score 5\/6/);
    await chestLower.getByRole('button',{name:'Next image case'}).click();
    const forearm=hub.locator('[data-review-case="forearm-recentre"]');
    const cut=forearm.locator('[data-review-primary] [data-recon="forearm-off-receptor"][data-state="ready"] canvas');
    await cut.waitFor();
    assert.match(await forearm.innerText(),/Case 6 of 8/);
    assert.equal(await forearm.getByRole('button',{name:'Show simulator comparison'}).count(),0);
    for(const i of [0,4])await forearm.getByRole('radio').nth(i).check();
    await forearm.getByRole('button',{name:'Submit review'}).click();
    assert.match(await forearm.innerText(),/Session score 7\/8/);
    await forearm.getByRole('button',{name:'Show simulator comparison'}).click();
    const centred=forearm.locator('[data-recon="forearm-recentred"][data-state="ready"] canvas');
    await centred.waitFor();
    const topBand=el=>{
     const {width,height}=el,data=el.getContext('2d').getImageData(0,0,width,18).data;
     let pixels=0;for(let i=0;i<data.length;i+=4)if(data[i]>65)pixels++;
     return [width,height,pixels];
    };
    const clippedElbow=await cut.evaluate(topBand),repositioned=await centred.evaluate(topBand);
    assert.deepEqual(clippedElbow.slice(0,2),[300,400]);
    assert.deepEqual(repositioned.slice(0,2),[300,400]);
    assert.ok(clippedElbow[2]>200&&repositioned[2]<clippedElbow[2]*0.65,JSON.stringify({clippedElbow,repositioned}));
    if(process.env.RECON_CAPTURE_DIR)await forearm.locator('.recon-pair').screenshot({path:process.env.RECON_CAPTURE_DIR+'/forearm-recentred.png'});
    await forearm.getByRole('button',{name:'Next image case'}).click();
    const noise=hub.locator('[data-review-case="chest-noise"]');
    const low=noise.locator('[data-review-primary] [data-recon="chest-low-mas"][data-state="ready"] canvas');
    await low.waitFor();
    assert.match(await noise.innerText(),/Case 7 of 8/);
    assert.equal(await noise.getByRole('button',{name:'Show simulator comparison'}).count(),0);
    assert.equal(await noise.locator('[data-review-feedback], [data-comparison-cue]').count(),0);
    await noise.getByRole('radio').nth(1).check();
    assert.ok(await noise.getByRole('button',{name:'Submit review'}).isDisabled());
    await noise.getByRole('radio').nth(5).check();
    await noise.getByRole('button',{name:'Submit review'}).click();
    assert.match(await noise.innerText(),/Session score 9\/10/);
    assert.match(await noise.getByRole('link',{name:/AAPM guidance/}).getAttribute('href'),/aapm\.org/);
    await noise.getByRole('button',{name:'Show simulator comparison'}).click();
    const normal=noise.locator('[data-recon="chest-pa"][data-state="ready"] .recon-detector-frame canvas');
    await normal.waitFor();
    assert.match(await noise.locator('[data-comparison-cue]').innerText(),/one quarter/);
    const getDetail=canvas=>canvas.evaluate(c=>{
      const {width:w,height:h}=c,p=c.getContext('2d').getImageData(0,0,w,h).data;
      let sum=0,count=0,mean=0;
      for(let y=Math.floor(.38*h);y<.7*h;y++)for(let x=Math.floor(.43*w);x<.57*w;x++){
        const i=(y*w+x)*4;
        sum+=(2*p[i]-p[i-4]-p[i+4])**2;mean+=p[i];
        count++;
      }
      return {w,h,detail:Math.sqrt(sum/count),mean:mean/count,url:c.toDataURL()};
    });
    for(const detail of await noise.locator("[data-noise-detail]").all()) await detail.waitFor();
    const detailMatches=await noise.locator('.recon-pair figure').evaluateAll(figures=>figures.every(figure=>{
      const c=figure.querySelector('.recon-detector-frame canvas'),crop=figure.querySelector('[data-noise-detail]');
      if(!crop?.width||!crop.height)return false;
      const pixels=c.getContext('2d').getImageData(Math.floor(c.width*.43),Math.floor(c.height*.48),crop.width,crop.height).data;
      return crop.getContext('2d').getImageData(0,0,crop.width,crop.height).data.every((v,i)=>v===pixels[i]);
    }));
    assert.ok(detailMatches,'Enlarged views must use the exact same pixel crop from each acquisition');
    assert.equal(await noise.locator('[data-noise-detail]').count(),2);
    const [lower,standard]=await Promise.all([getDetail(low),getDetail(normal)]);
    assert.deepEqual([lower.w,lower.h],[standard.w,standard.h]);
    assert.equal(standard.url,normalPA,'Comparison must reuse the normal PA acquisition');
    assert.ok(lower.detail>standard.detail*1.1,`Lower simulated exposure should increase local grain: ${lower.detail} vs ${standard.detail}`);
    assert.ok(Math.abs(lower.mean-standard.mean)<5,"Similar average display brightness must not hide the difference in grain");
    if(process.env.RECON_CAPTURE_DIR) await noise.locator('.recon-pair').screenshot({path:process.env.RECON_CAPTURE_DIR+'/chest-exposure-noise.png'});
    await noise.getByRole('button',{name:'Next image case'}).click();
    const laterality=await verifyHipLateralityReview(hub);
    assert.match(await laterality.innerText(),/Session score 11\/12/);
    await laterality.getByRole('button',{name:'Next image case'}).click();
    await first.getByRole('button',{name:'Skip to next image case'}).click();
    await second.getByRole('button',{name:'Skip to next image case'}).click();
    await third.getByRole('button',{name:'Skip to next image case'}).click();
    await actual.waitFor();
    await abdomen.getByRole('radio').nth(0).check();
    await abdomen.getByRole('radio').nth(4).check();
    await abdomen.getByRole('button',{name:'Submit review'}).click();
    assert.match(await abdomen.innerText(),/Session score 11\/12/,'Revisiting a case must not overwrite its first-attempt score');

   }
   if(title==='Exposure factors'){
    const areaSelect=hub.getByLabel('Exposure anatomical area');
    const projectionSelect=hub.getByLabel('Exposure projection');
    const regions=await areaSelect.locator('option').evaluateAll(options=>options.map(o=>o.value));
    let total=0;
    for(const region of regions){
     await areaSelect.selectOption(region);
     const ids=await projectionSelect.locator('option').evaluateAll(options=>options.map(o=>o.value));
     assert.ok(ids.length>0,'No projections for '+region);
     for(const id of ids){
      await projectionSelect.selectOption(id);
      const detail=hub.locator(`[data-projection-exposure="${id}"]`);
      assert.equal(await detail.count(),1,'Missing exposure details for '+id);
      assert.equal(await hub.locator('.projection-exposure-factor').count(),5);
      for(const name of ['kvp','mas','sid','grid','aec'])assert.equal(await detail.locator(`[data-factor="${name}"]`).count(),1);
      assert.match(await detail.getByRole('heading',{name:'Projection-specific considerations'}).textContent(),/Projection-specific/);
      assert.ok((await detail.locator('.projection-exposure-grid').innerText()).length>250);
      assert.equal(await hub.locator('.projection-exposure-selected').getAttribute('data-exposure-id'),id);
      total++;
     }
    }
    assert.equal(total,38,'Every defined radiographic projection must have exposure guidance');
    await areaSelect.selectOption('Chest');
    await projectionSelect.selectOption('chest-pa-erect');
    assert.match(await hub.locator('[data-projection-exposure="chest-pa-erect"] [data-factor="kvp"]').innerText(),/125 kVp/);
    assert.match(await hub.locator('[data-projection-exposure="chest-pa-erect"] [data-factor="sid"]').innerText(),/180 cm/);
    await areaSelect.selectOption('Elbow');
    await projectionSelect.selectOption('elbow-ap');
    assert.match(await hub.locator('[data-projection-exposure="elbow-ap"] [data-factor="mas"]').innerText(),/3 mAs/);
   }
   if(title==='Radiographic anatomy'){
    const atlas=hub.locator('.exposure-library');
    const region=atlas.getByLabel('Anatomical region',{exact:true});
    const projection=atlas.getByLabel('Projection',{exact:true});
    const regions=await region.locator('option').allTextContents();
    const visited=new Set();
    for(const name of regions){
     await region.selectOption(name);
     for(const id of await projection.locator('option').evaluateAll(items=>items.map(item=>item.value))){
      await projection.selectOption(id);
      assert.equal(await atlas.locator('[data-projection-exposure="'+id+'"]').count(),1);
      assert.equal(await atlas.getByRole('button',{name:/^Practise /}).count(),1);
      visited.add(id);
     }
    }
    assert.equal(visited.size,38);
    await region.selectOption('Elbow');
    await projection.selectOption('elbow-ap');
    await atlas.getByRole('button',{name:'Radial head',exact:true}).click();
    assert.equal(await atlas.locator('.reference-anatomy-pin').count(),1);
    assert.equal(await hub.locator('.learning-example-image').count(),0,'Keep unrelated chest and CT examples out of the selected atlas region');
   }
   if(id==='curriculum' || id==='physics-course'){
    const course=hub.locator('.learning-course');
    await course.waitFor();
    assert.equal(await course.locator('summary').count(),id==='curriculum'?4:6);
    assert.doesNotMatch(await course.textContent(),/Current capability and evidence gaps|Testable development stages|Implementation contract|Curriculum outcomes/);
    await course.locator('summary').first().click();
    assert.ok(await course.locator('details[open] p').first().isVisible());
    assert.ok(await course.locator('a[href*="radiopaedia.org/cases/"]').count()>0);
    if(id==='curriculum'){
      const lesson=course.locator('details').first();
      await lesson.getByRole('button',{name:'Continue to worked example'}).click();
      assert.equal(await lesson.locator('[data-stage="example"]').isVisible(),true);
      await lesson.getByRole('button',{name:'Test your knowledge',exact:true}).click();
      const ids=new Set();
      for(let k=0;k<4;k++){
        const stage=lesson.locator('[data-stage="test"]');
        ids.add(await stage.getAttribute('data-case-id'));
        assert.equal(await stage.getByRole('button',{name:'Check answer'}).isDisabled(),true);
        await stage.getByRole('radio').first().check();
        await stage.getByRole('button',{name:'Check answer'}).click();
        assert.match(await stage.getByRole('status').innerText(),/Best answer:/);
        await stage.getByRole('button',{name:'Next scenario'}).click();
        assert.equal(await stage.getByRole('status').count(),0);
      }
      assert.equal(ids.size,4);
      assert.equal(await lesson.locator('[data-stage="test"]').getAttribute('data-case-id'),[...ids][0]);
    }
    if(id==='physics-course'){
      assert.equal(await course.locator('.physics-figure svg').count(),9);
      const figure=course.locator('.physics-figure').first();
      assert.equal(await figure.locator('ol').count(),1);
      await figure.getByRole('button',{name:'Hide labels'}).click();
      assert.equal(await figure.locator('ol').count(),0);
      await figure.getByRole('button',{name:'Show labels'}).click();
      assert.equal(await figure.locator('ol').count(),1);
    }
   }
   if(id!=='position-fix'&&id!=='curriculum'&&id!=='physics-course'&&title!=='Radiographic anatomy'&&title!=='Pathology search strategy'&&title!=='Examination reference'){
    const examples=hub.locator('.learning-example-image');
    assert.equal(await examples.count(),2,`Expected two examples for ${title}`);
    for(const image of await examples.all()){
     await image.scrollIntoViewIfNeeded();
     await image.evaluate(async img=>{
      if(!(img instanceof HTMLImageElement))throw new Error('Not an image');
      if(!img.complete)await new Promise((resolve,reject)=>{img.addEventListener('load',resolve,{once:true});img.addEventListener('error',reject,{once:true});});
      if(img.naturalWidth===0)throw new Error(`Missing learning image: ${img.src}`);
     });
     assert.ok((await image.getAttribute('alt')).length>20);
    }
   }
   assert.equal(await hub.locator('.area-card').count(),0);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   if(title==='Examination reference'){
    const library=hub.locator('.exposure-library'),select=library.locator('select');
    const projections=await select.locator('option').evaluateAll(options=>options.map(o=>o.value));
    for(const id of projections){
     await select.selectOption(id);
     const realIds=['chest-pa-erect',...Object.keys(JSON.parse(readFileSync(new URL('../src/core/real-radiograph-manifest.json',import.meta.url),'utf8')))];
     const isReal=realIds.includes(id);
     const expected=isReal?[]:[`/reference/${id}-position.svg`,`/reference/${id}-collimation.svg`];
     if(!isReal)assert.equal(await library.getByRole('link',{name:/^Open .+ reference$/}).count(),1,'Missing projection source: '+id);
     if(isReal){
      const img=library.locator(`img[data-clinical-reference="${id}"]`);
      assert.equal(await img.count(),1,`Missing verified projection ${id}`);
      await img.scrollIntoViewIfNeeded();
      await img.evaluate(async element=>{
       if(!element.complete)await new Promise((resolve,reject)=>{element.addEventListener('load',resolve,{once:true});element.addEventListener('error',reject,{once:true});});
       if(element.naturalWidth<250||element.naturalHeight<250)throw Error('Missing or low-resolution radiograph: '+element.src);
      });
      assert.match(await library.locator('.reference-real-figure figcaption').innerText(),/radiographic anatomy/);
      assert.equal(await library.locator('.reference-position-steps').count(),1);
     }
     assert.equal(await library.locator('canvas').count(),0);
     assert.equal(await library.locator('.reference-illustration img').count(),expected.length);
     for(const src of expected){
      const img=library.locator(`img[src="${src}"]`);
      await img.scrollIntoViewIfNeeded();
      await page.waitForFunction(path=>{
       const element=document.querySelector(`img[src="${path}"]`);
       return element instanceof HTMLImageElement && element.complete && element.naturalWidth>0;
      },src);
      assert.match(await img.getAttribute('alt'),/diagram|schematic/i);
     }
     assert.equal(await library.locator('.reference-image-missing').count(),0);
     assert.equal(await library.locator(`[data-projection-exposure="${id}"]`).count(),1);
     assert.equal(await library.locator('.projection-exposure-factor').count(),5);
     assert.ok((await library.locator('.projection-exposure-details').innerText()).includes('simulator starting values'));
     assert.ok((await library.locator('.reference-summary').innerText()).length>30);
    }
    await select.selectOption('elbow-lateral');
    assert.match(await library.innerText(),/90/);
    await select.selectOption('chest-pa-erect');
    assert.equal(await select.inputValue(),'chest-pa-erect');
   }
   if(title==='Pathology search strategy'){
    await validateWristWorkedCase(page);
    const select=hub.getByLabel('Pathology',{exact:true});
    const cases=[['pneumothorax','pneumothorax.jpg',877,807],['pleural-effusion','pleural-effusion.png',1030,871],['intracranial-haemorrhage','intracranial-haemorrhage.jpg',1200,1484], ...JSON.parse(readFileSync(new URL('../public/pathology/sources.json', import.meta.url),'utf8')).map(i=>[i.id,i.src.split('/').pop(),i.width,i.height])];
    assert.equal(await select.locator('option').count(),cases.length);
    for(const [id,file,width,height] of cases){
     await select.selectOption(id);
     const frame=hub.locator('.pathology-image-frame');
     await page.waitForFunction(()=>document.querySelector('.pathology-image-frame')?.dataset.state==='ready');
     assert.equal(await frame.locator('img').getAttribute('src'),`/pathology/${file}`);
     assert.deepEqual(await frame.locator('img').evaluate(i=>[i.naturalWidth,i.naturalHeight]),[width,height]);
     assert.equal(await hub.getByRole('button',{name:'Reveal findings'}).getAttribute('aria-expanded'),'false');
     assert.equal(await hub.locator('.pathology-guidance').count(),0);
     await hub.getByRole('button',{name:'Reveal findings'}).click();
     assert.equal(await hub.getByRole('heading',{name:'Findings in this image'}).isVisible(),true);
     const comparison=hub.getByRole('region',{name:'Normal versus abnormal comparison'});
     assert.equal(await comparison.count(),1);
     assert.equal(await comparison.getByRole('heading',{name:'Why the appearance changes'}).isVisible(),true);
     const explanation=comparison.locator(`img[src="/pathology/${file}"]`);
     assert.equal(await explanation.count(),1);
     assert.equal(await comparison.getByRole('heading',{name:'How to distinguish it in practice'}).isVisible(),true);
     await explanation.evaluate(async img=>{if(!img.complete)await new Promise((ok,bad)=>{img.addEventListener('load',ok,{once:true});img.addEventListener('error',bad,{once:true});});if(img.naturalWidth===0)throw Error('Missing pathology explanatory diagram');});
     assert.equal(await hub.locator('.pathology-credit a').count()>0,true);
     await hub.getByRole('button',{name:'Enlarge image'}).click();
     assert.equal(await page.getByRole('dialog').isVisible(),true);
     assert.equal(await page.getByRole('dialog').locator('img').getAttribute('src'),`/pathology/${file}`);
     await page.keyboard.press('Escape');
     assert.equal(await page.getByRole('dialog').count(),0);
     assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    }
    await hub.getByLabel('Search pathology').fill('scaphoid');
    assert.equal(await select.locator('option').count(),1);
    await page.waitForFunction(()=>document.querySelector('.pathology-case')?.dataset.lesson==='scaphoid-fracture');
    await hub.getByLabel('Search pathology').fill('no-matching-condition');
    assert.equal(await hub.locator('.pathology-case').count(),0);
    await hub.getByRole('button',{name:'Clear filters'}).click();
    await hub.getByLabel('Anatomical region',{exact:true}).selectOption('Abdomen');
    assert.equal(await select.locator('option').count(),3);
    await hub.getByLabel('Anatomical region',{exact:true}).selectOption('All regions');
    await select.selectOption('knee-osteoarthritis');
    await page.waitForFunction(()=>document.querySelector('.pathology-image-frame')?.dataset.state==='ready');
    await page.screenshot({path:`/tmp/bucky-pathology-${viewport.width}.png`,fullPage:true});
    // A failed image must not leave another diagnosis's image visible; retry must recover.
    await page.route('**/pathology/pleural-effusion.png',route=>route.fulfill({status:503,body:'unavailable'}));
    await select.selectOption('pleural-effusion');
    await hub.getByRole('alert').waitFor();
    assert.equal(await hub.locator('.pathology-image-frame img').count(),0);
    assert.equal(await hub.getByRole('button',{name:'Enlarge image'}).isDisabled(),true);
    await page.unroute('**/pathology/pleural-effusion.png');
    await hub.getByRole('button',{name:'Retry image'}).click();
    await page.waitForFunction(()=>document.querySelector('.pathology-image-frame')?.dataset.state==='ready');
    // A late response from a previous selection cannot replace the current image.
    let release,arrived;
    const gate=new Promise(r=>{release=r}),requested=new Promise(r=>{arrived=r});
    await page.route('**/pathology/pneumothorax.jpg',async route=>{arrived();await gate;await route.continue()});
    await select.selectOption('pneumothorax');await requested;
    await select.selectOption('intracranial-haemorrhage');
    release();await page.waitForLoadState('networkidle');
    assert.equal(await hub.locator('.pathology-image-frame img').getAttribute('src'),'/pathology/intracranial-haemorrhage.jpg');
    await page.unroute('**/pathology/pneumothorax.jpg');
   }
   await hub.getByRole('button',{name:'All learning areas'}).click();
  }
  assert.deepEqual(anatomyRequests,[],'Learning must not load model/reference/CT assets');
  // Exposure view must link to the same projection in the examination reference and X-ray practice.
  await hub.getByRole('button',{name:'Exposure factors'}).click();
  await hub.getByLabel('Exposure anatomical area').selectOption('Wrist');
  await hub.getByLabel('Exposure projection').selectOption('wrist-lateral');
  await hub.getByRole('button',{name:'View positioning reference for this projection'}).click();
  assert.equal(await hub.locator('.exposure-library select').inputValue(),'wrist-lateral');
  assert.equal(await hub.locator('[data-projection-exposure="wrist-lateral"]').count(),1);
  await hub.getByRole('button',{name:'All learning areas'}).click();
  await hub.getByRole('button',{name:'Exposure factors'}).click();
  await hub.getByLabel('Exposure anatomical area').selectOption('Chest');
  await hub.getByLabel('Exposure projection').selectOption('chest-pa-erect');
  await hub.getByRole('button',{name:'Open this projection in the X-ray workspace'}).click();
  assert.equal(await page.getByTestId('sim-case').locator('.sim-case-detail strong').innerText(),'Chest · PA erect');
  await page.getByRole('button',{name:'Learning',exact:true}).click();
  await hub.getByRole('heading',{name:'Choose a learning area'}).waitFor();
  // The Learning view remounts at the home screen, so no back link is rendered.

  // The atlas must open the exact projection, including positioning-only exams.
  await hub.getByRole('button',{name:'Radiographic anatomy'}).click();
  await hub.getByLabel('Anatomical region',{exact:true}).selectOption('Hand');
  await hub.getByLabel('Projection',{exact:true}).selectOption('hand-pa');
  assert.equal(await hub.getByRole('listitem').filter({hasText:/slight overlap of the fourth and fifth heads/}).count(),0);
  await hub.getByLabel('Projection',{exact:true}).selectOption('hand-oblique');
  await hub.getByRole('listitem').filter({hasText:/slight overlap of the fourth and fifth heads/}).waitFor();
  await hub.getByText(/ring- and little-finger metacarpal heads is expected/).waitFor();
  await hub.getByRole('button',{name:/^Practise Hand/}).click();
  assert.match(await page.getByTestId('sim-case').locator('.sim-case-detail strong').innerText(),/Hand.*oblique/i);
  await page.getByRole('button',{name:'Learning',exact:true}).click();
  // The anatomy practice link must enter examination selection as well.
  await hub.getByRole('button',{name:'Radiographic anatomy'}).click();
  await hub.getByRole('button',{name:'Choose an X-ray examination'}).click();
  const exams=page.locator('.exam-selection');
  assert.equal(await exams.isVisible(),true);
  assert.equal(await page.locator('.patient-positioner, canvas').count(),0);
  const groups=exams.getByRole('region');
  assert.deepEqual(await groups.locator(':scope > h2').allTextContents(),[
   'Chest & abdomen','Head & spine','Upper limb','Pelvis & lower limb','Adapted views',
  ]);
  const search=exams.getByRole('searchbox');
  const adapted=exams.getByRole('region',{name:'Adapted views',exact:true});
  for(const query of ['lateral hip','cross table','horizontal-beam lateral hip','Danelius–Miller']){
   await search.fill(query);
   assert.equal(await adapted.getByRole('button',{name:/Horizontal-beam lateral hip/}).count(),1,query);
   assert.equal(await exams.locator('.area-card').count(),1,query+' must not select a standard AP projection');
  }
  await adapted.getByRole('button',{name:/Horizontal-beam lateral hip/}).click();
  assert.equal(await page.getByTestId('adapted-hip-workspace').count(),1);
  assert.equal(await page.getByTestId('sim-expose').count(),0);
  await page.getByRole('button',{name:'Change examination'}).click();
  assert.equal(await exams.isVisible(),true);
  await search.fill('hip');
  await exams.getByRole('button',{name:/^Hip AP/}).click();
  assert.equal(await adapted.getByRole('button',{name:/Horizontal-beam lateral hip/}).count(),1);
  assert.equal(await exams.getByRole('button',{name:/Hip AP Open positioning workspace/}).count(),1);
  await exams.getByRole('button',{name:'All examinations'}).click();
  await exams.getByRole('searchbox').fill('no-matching-exam');
  assert.match(await exams.getByRole('status').innerText(),/No examinations match/);
  await exams.getByRole('searchbox').fill('elbow');
  await exams.locator('.area-card').click();
  assert.equal(await exams.locator('.area-card').count(),2);
  assert.match(await exams.locator('.availability-note').filter({hasText:'Articulated left musculoskeletal teaching model'}).innerText(),/Articulated left musculoskeletal teaching model/);
  await exams.getByRole('button',{name:'All examinations'}).click();
  await exams.getByRole('searchbox').fill('chest');
  await exams.locator('.area-card').click();
  // Avoid downloading large assets: navigation and selected projection are the assertion.
  await page.route('**/cases/**',route=>route.abort());
  await page.route('**/anatomy/regional/**',route=>route.abort());
  await exams.getByRole('button',{name:'Chest PA erect Open positioning workspace'}).click();
  await page.getByTestId('sim-case').waitFor();
  assert.equal(await page.getByTestId('sim-case').locator('.sim-case-detail strong').innerText(),'Chest · PA erect');
  await page.getByRole('button',{name:'Change examination'}).click();
  assert.equal(await exams.isVisible(),true);
  assert.equal(await page.getByTestId('sim-case').count(),0);
  assert.equal(await page.getByRole('button',{name:'CT',exact:true}).count(),0,'Retired CT navigation must not appear');
  assert.equal(await page.getByRole('button',{name:/Enter CT|Open CT lab|Practise CT review/}).count(),0);
  await page.getByRole('button',{name:'Learning',exact:true}).click();
  await page.getByRole('button',{name:'Radiography',exact:true}).click();
  assert.equal(await exams.isVisible(),true);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.deepEqual(volumeRequests,[],'Active app must not request archived CT or fallback volumes');
  assert.deepEqual(errors,[]);
  console.log(`Learning areas, pathology images/reveal/enlargement/error recovery, projection-specific positioning schematics and exam navigation passed (${viewport.width}px).`);
  await page.close();
 }
}finally{await browser.close()}
