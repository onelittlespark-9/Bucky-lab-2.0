import {openCollimation} from './browser-collimation.mjs';
/** Reproduce a discrete lateral anatomy review through the actual simulator,
 * then verify that the same import is rejected by the production build. */
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {atlasTorsoDisplay,decodeRegionalMesh,poseRegionalMesh} from '../src/core/regional-mesh.ts';
import {regionalDetectorCm,positioningViewport} from '../src/core/detector-workspace.ts';
import {correctLateralReviewContact} from '../src/core/lateral-detector-contact.ts';
import {renderRoomSurface} from '../src/core/room-surface-projection.ts';
import {regionalPresetField} from '../src/core/projection-material-path.ts';
import {projectElbow} from '../src/core/mesh-elbow.ts';
import {RADIOGRAPHIC_POSITIONS} from '../src/core/radiographic-positions.ts';

const root=process.argv[2]??'build/radregistry-source-review/browser-review';
const p=RADIOGRAPHIC_POSITIONS.find(p=>p.id==='chest-lateral-erect');
const [w,h]=regionalDetectorCm(p).map(cm=>cm*10), viewport=positioningViewport(p,h);
const field=regionalPresetField(p.region);
const cfg={view:'AP',flexion:0,rotation:0,patientX:0,patientY:0,...p.exposure,tubeAngleDeg:p.tubeAngleDeg,
 field:{x:field.x*w/100,y:field.y*h/100,width:field.width*w/100,height:field.height*h/100}};
const g={sidMm:cfg.sidCm*10,sourceDistanceMm:cfg.sidCm*10,detectorWidthMm:w,detectorHeightMm:h,tubeAngleDeg:p.tubeAngleDeg,beam:p.beam,field};
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const file=(pose,ext)=>join(root,pose+'-review.'+ext);
const results={};
const mobile=process.env.LATERAL_REVIEW_MOBILE==='1';
const browser=await chromium.launch({
 executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE||undefined,
 headless:true,args:['--disable-webgl','--disable-gpu'],
});
try{
 for(const dev of [true,false]){
  const port=dev?4179:4180, url='http://127.0.0.1:'+port;
  const server=spawn(process.execPath,['node_modules/vite/bin/vite.js',...(dev?[]:['preview']),'--host','127.0.0.1','--port',String(port),'--strictPort'],{stdio:'inherit'});
  const page=await browser.newPage(mobile?{viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true}:{viewport:{width:1280,height:900}});
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  try{
   let ok=false;
   for(let i=0;i<120&&!ok;i++){try{ok=(await fetch(url)).ok}catch{}if(!ok)await new Promise(r=>setTimeout(r,250));}
   assert.ok(ok,'Vite startup');
   await page.goto(url+'/?lateralReview=1');
   await page.getByRole('button',{name:'Radiography',exact:true}).click();
   const exams=page.locator('.exam-selection');
   for(const name of ['Chest','Lateral erect'])await exams.locator('.area-card').filter({has:page.getByText(name,{exact:true})}).click();
   await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>0,null,{timeout:60000});
   assert.match(await page.getByTestId('anatomy-limit').innerText(),/Positioning practice only/);
   await openCollimation(page);
   if(!dev){
    assert.equal(await page.getByText('Registered chest anatomy review (experimental)',{exact:true}).count(),0);
    assert.equal(await page.getByTestId('chest-source-panel').count(),0);
    assert.equal(await page.getByTestId('regional-workspace').getAttribute('data-anatomy-source'),'atlas');
    assert.equal(await page.getByTestId('lateral-review-pose').count(),0);
    await page.getByTestId('sim-expose').click();
    await page.waitForFunction(()=>Number(document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.attenuatingPixels)>0,null,{timeout:60000});
    await page.getByRole('button',{name:'Accept image',exact:true}).waitFor();
    results.productionImportRejected=true;
    assert.deepEqual(errors,[]);
    continue;
   }
   await page.getByText('Registered chest anatomy review (experimental)',{exact:true}).click();
   const input=page.getByLabel('Registered scan candidate files');
   const load=async (mesh,manifest)=>{await input.setInputFiles([mesh,manifest]);await page.getByRole('button',{name:'Load review candidate',exact:true}).click();};
   const canvas=page.getByTestId('tube-eye-viewport').locator('canvas');
   for(const [label,seed,angle] of [['rest',2,0],['raised',3,165]]){
    const registration=JSON.parse(await readFile(file(label,'json'),'utf8'));
    const bytes=await readFile(file(label,'bin'));
    assert.equal(sha(bytes),registration.binarySha256);
    const initial=poseRegionalMesh({...decodeRegionalMesh(new Uint8Array(bytes).buffer),registration},p.region,p.projection,0,0,0);
    const {pose,correctionMm}=correctLateralReviewContact(initial,g);
    assert.ok(correctionMm>0,'Expected the fitted skin to require a contact correction');
    const view=renderRoomSurface(atlasTorsoDisplay(pose,registration,false,.32),g,viewport.scale,viewport.offsetYmm);
    const scatterModel=angle===165?'transmitted-single-scatter':undefined;
    const rendered=projectElbow({triangles:[],medial:[0,0,0],lateral:[1,0,0]},
     {...cfg,detector:{grid:!!p.exposure.grid,seed,scatterStrength:.08,scatterModel}},pose,{width:w,height:h});
    await load(file(label,'bin'),file(label,'json'));
    const poseLabel=page.getByTestId('lateral-review-pose');
    await poseLabel.filter({hasText:new RegExp(angle+'°')}).waitFor();
    if(registration.forearmSource)assert.match(await poseLabel.innerText(),/Both forearms include the radius and ulna/);
    // Verify the user-facing room canvas and projection at this imported pose.
    const surface=await canvas.evaluate(c=>{
     const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
     return {alpha:Array.from(d.filter((_,i)=>i%4===3)),width:c.width,height:c.height};
    });
    assert.equal(surface.width,view.width);assert.equal(surface.height,view.height);
    const occupancy=Buffer.from(surface.alpha.map(a=>a?1:0));
    assert.equal(sha(occupancy),sha(view.data.filter((_,i)=>i%4===3).map(a=>a?1:0)));
    assert.ok(Number(await page.getByTestId('room-3d-canvas').getAttribute('data-anatomy-pixels'))>0);
    if(label==='rest'){
     await load(file('rest','bin'),file('raised','json'));
     assert.match(await page.getByTestId('chest-import-error').innerText(),/hash mismatch/);
     assert.match(await page.getByTestId('lateral-review-pose').innerText(),/arms down/);
    }
    const room=page.getByTestId('room-3d-canvas');
    let fittedFrame=null;
    if(label==='raised'){
     // The fixed detector and the source surface fit without clipping, but
     // the acquisition and tube-eye canvas retain their original geometry.
     await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.fittedFramePaddingPx)>8,null,{timeout:60000});
     assert.ok(Number(await room.getAttribute('data-fitted-anatomy-top-mm'))>registration.displayY[1]+100);
     const first=await room.evaluate(c=>c.toDataURL());
     await page.getByRole('button',{name:'Focus anatomy',exact:true}).click();
     await page.waitForFunction(first=>{
      const room=document.querySelector('[data-testid="room-3d-canvas"]');
      return Number(room?.dataset.fittedFramePaddingPx)>8&&room.toDataURL()!==first;
     },first);
     fittedFrame={paddingPx:Number(await room.getAttribute('data-fitted-frame-padding-px')),
      topMm:Number(await room.getAttribute('data-fitted-anatomy-top-mm'))};
    }else assert.equal(await room.getAttribute('data-fitted-frame-padding-px'),null);
    await room.screenshot({path:join(root,label+'-positioning'+(mobile?'-mobile':'')+'.png')});
    await page.getByTestId('sim-expose').click();
    await page.waitForFunction(()=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState==='exposed',null,{timeout:60000});
    assert.equal(await page.getByRole('button',{name:'Accept image',exact:true}).count(),0);
    const gray=Buffer.from(await canvas.evaluate(c=>Array.from(c.getContext('2d').getImageData(0,0,c.width,c.height).data.filter((_,i)=>i%4===0))));
    assert.equal(sha(gray),sha(rendered.radiograph.filter((_,i)=>i%4===0)));
    await canvas.screenshot({path:join(root,label+'-exposure'+(mobile?'-mobile':'')+'.png')});
    results[label]={fittedFrame,correctionMm,positioningMaskSha256:sha(occupancy),radiographSha256:sha(gray),
     primaryAttenuationSha256:sha(Buffer.from(rendered.lineIntegral.buffer)),visibleRoomPixels:view.visible,attenuatingPixels:Number(await canvas.getAttribute('data-attenuating-pixels'))};
    await page.getByRole('button',{name:'Position patient',exact:true}).click();
   }
   for(const key of ['positioningMaskSha256','radiographSha256','primaryAttenuationSha256'])assert.notEqual(results.rest[key],results.raised[key]);
   await page.getByRole('button',{name:'Restore atlas',exact:true}).click();
   await page.getByTestId('anatomy-limit').waitFor();
   await page.waitForFunction(()=>document.querySelector('[data-testid="chest-source-panel"]')?.getAttribute('data-load-state')==='atlas',null,{timeout:60000});
   assert.equal(await page.getByTestId('lateral-review-pose').count(),0);
  }finally{await page.close();server.kill();}
  assert.deepEqual(errors,[]);
 }
 await writeFile(join(root,mobile?'browser-validation-mobile.json':'browser-validation.json'),JSON.stringify(results,null,2)+'\n');
 console.log(JSON.stringify(results,null,2));
}finally{await browser.close();}
