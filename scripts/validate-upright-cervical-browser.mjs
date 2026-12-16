import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {chromium,webkit} from 'playwright';
import {expectStarterCollimation,openCollimation} from './browser-collimation.mjs';

const wk=process.env.BROWSER==='webkit',port=wk?4212:4210;
const output=process.env.CERVICAL_EVIDENCE??'browser-artifacts';
const ref=process.env.CERVICAL_REFERENCE_DIST;
const compareDetector=process.env.CERVICAL_COMPARE_DETECTOR==='1';
const sites=[[port,process.env.CERVICAL_DIST??'dist'],...(ref?[[port+1,ref]]:[])];
const servers=sites.map(([p,dist])=>spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',String(p),'--strictPort','--bypass-lock','--outDir',dist],{stdio:'inherit'}));
let browser;
try{
 await mkdir(output,{recursive:true});
 for(const [p] of sites){
  let ready=false;
  for(let i=0;i<80&&!ready;i++){try{ready=(await fetch('http://127.0.0.1:'+p)).ok;}catch{}if(!ready)await new Promise(r=>setTimeout(r,250));}
  assert.ok(ready);
 }
 browser=wk?await webkit.launch({headless:true}):await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-gpu','--disable-webgl']});
 for(const width of [390,1280])for(const [projection,id] of [['Lateral erect','lateral'],['AP','ap'],['Odontoid open mouth','odontoid']]){
  const matches=[];
  for(const [p] of sites){
   const touch=width===390,active=p===port,errors=[],requests=[];
   const page=await browser.newPage({viewport:{width,height:850},isMobile:touch,hasTouch:touch,deviceScaleFactor:1,reducedMotion:'reduce'});
   page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(new URL(r.url()).pathname));
   await page.goto('http://127.0.0.1:'+p);
   await page.getByRole('button',{name:'Radiography',exact:true}).click();
   const exams=page.locator('.exam-selection');
   await exams.locator('.area-card').filter({has:page.getByText('Cervical spine',{exact:true})}).click();
   await exams.locator('.area-card').filter({has:page.getByText(projection,{exact:true})}).click();
   const ws=page.getByTestId('regional-workspace'),room=page.getByTestId('room-3d-canvas');
   await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>0,null,{timeout:60000});
   if(id!=='odontoid'){
    assert.equal(await ws.getAttribute('data-room-context'),'same-source-exterior');
    assert.equal(await ws.getAttribute('data-anatomy-source'),'registered-regional-density');
    assert.ok(requests.includes('/anatomy/registered-cervical-spine/density.bin'));
   }else{
    await page.getByTestId('anatomy-limit').waitFor();
    assert.ok(!requests.includes('/anatomy/registered-cervical-spine/density.bin'));
   }
   await expectStarterCollimation(page);
   const shift=()=>ws.getAttribute('data-cervical-lateral-support-mm');
   assert.equal(await shift(),(active||compareDetector)&&id==='lateral'?'105.500':null);
   const signature=loc=>loc.evaluate(c=>c.toDataURL()).then(s=>createHash('sha256').update(s).digest('hex'));
   const initialRoom=await signature(room);
   const path=output+'/cervical-'+id+'-'+(wk?'webkit':'chromium')+'-'+width+'-'+(active?'candidate':'reference');
   if(id==='lateral')await room.screenshot({path:path+'-room.png'});
   await page.getByRole('button',{name:'Tube’s-eye only',exact:true}).click();
   const live=page.getByTestId('tube-eye-viewport');
   const eye=live.locator('canvas[data-render-state="positioning"]'),image=live.locator('canvas[data-render-state="exposed"]');
   await eye.waitFor();
   const initialEye=await signature(eye);
   const expose=async()=>{
    await openCollimation(page,220,270);
    await page.getByTestId('sim-expose').click();
    await image.waitFor({timeout:60000});
    let grays=await image.evaluate(c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let max=0;for(let i=0;i<d.length;i+=4)max=Math.max(max,d[i]);return [c.width,c.height,max];});
    assert.deepEqual(grays.slice(0,2),[240,300]);
    assert.ok(grays[2]>45);
    return signature(image);
   };
   const neutral=await expose();
   let moved=null,movedEye=null,c4=null;
   if(id==='lateral'){
    // The neutral C4 source box projects to receptor centre on this
    // exact registered source and 180 cm focal geometry.
    c4=await image.evaluate(c=>{
     const data=c.getContext('2d').getImageData(0,0,240,300).data,roi=[];
     for(let y=142;y<=158;y++)for(let x=110;x<=130;x++)roi.push(data[(y*240+x)*4]);
     roi.sort((a,b)=>a-b);
     return roi[Math.floor(.9*roi.length)]-roi[Math.floor(.1*roi.length)];
    });
    if(active)assert.ok(c4>=8,'Actual exposed C4 window should retain grayscale structure: '+c4);
   }
   if(id==='lateral'){
    await image.screenshot({path:path+'-exposure.png'});
    await page.getByRole('button',{name:'Repeat / reposition',exact:true}).click();
    await eye.waitFor();
    await page.getByRole('slider',{name:/^Rotation/}).fill('18');
    await page.getByRole('slider',{name:/^Horizontal position/}).fill('42');
    await page.getByRole('slider',{name:/^Vertical position/}).fill('64');
    assert.equal(await shift(),(active||compareDetector)?'118.071':null);
    await eye.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    movedEye=await signature(eye);
    assert.notEqual(movedEye,initialEye);
    moved=await expose();
    assert.notEqual(moved,neutral);
   }
   if(id==='odontoid')assert.equal(await page.getByRole('button',{name:'Accept image',exact:true}).count(),0);
   assert.ok(!requests.some(p=>p.startsWith('/cases/')),'Do not request an independent CT case');
   assert.deepEqual(errors,[]);
   matches.push({initialRoom,initialEye,neutral,movedEye,moved,c4});
   await page.close();
  }
  if(ref){
   if(id==='lateral'){
    const [candidate,baseline]=matches;
    for(const k of ['initialRoom','initialEye','movedEye'])
     if(compareDetector)assert.equal(candidate[k],baseline[k],k);else assert.notEqual(candidate[k],baseline[k],k);
    for(const k of ['neutral','moved'])assert.notEqual(candidate[k],baseline[k],k);
    if(compareDetector)assert.ok(candidate.c4>baseline.c4+5,'Actual C4 detector contrast did not improve');
   }else assert.deepEqual(matches[0],matches[1],'Do not change the neighbouring projection');
  }
  console.log(wk?'WebKit':'Chromium',width,id,ref?'matched reference comparison passed':'passed',matches.map(x=>x.c4));
 }
}finally{await browser?.close();for(const s of servers)s.kill();}
