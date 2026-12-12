import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {chromium,webkit} from 'playwright';
import {expectClosedCollimation,openCollimation} from './browser-collimation.mjs';

const wk=process.env.BROWSER==='webkit',port=wk?4212:4210;
const output=process.env.CERVICAL_EVIDENCE??'browser-artifacts';
const ref=process.env.CERVICAL_REFERENCE_DIST;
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
   await expectClosedCollimation(page);
   const shift=()=>ws.getAttribute('data-cervical-lateral-support-mm');
   assert.equal(await shift(),active&&id==='lateral'?'105.500':null);
   const signature=loc=>loc.evaluate(c=>c.toDataURL()).then(s=>createHash('sha256').update(s).digest('hex'));
   const initialRoom=await signature(room);
   const path=output+'/cervical-'+id+'-'+(wk?'webkit':'chromium')+'-'+width+'-'+(active?'fixed':'main');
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
   let moved=null;
   if(id==='lateral'){
    await image.screenshot({path:path+'-exposure.png'});
    await page.getByRole('button',{name:'Repeat / reposition',exact:true}).click();
    await eye.waitFor();
    await page.getByRole('slider',{name:/^Rotation/}).fill('18');
    await page.getByRole('slider',{name:/^Horizontal position/}).fill('42');
    await page.getByRole('slider',{name:/^Vertical position/}).fill('64');
    assert.equal(await shift(),active?'118.071':null);
    assert.notEqual(await signature(eye),initialEye);
    moved=await expose();
    assert.notEqual(moved,neutral);
   }
   if(id==='odontoid')assert.equal(await page.getByRole('button',{name:'Accept image',exact:true}).count(),0);
   assert.ok(!requests.some(p=>p.startsWith('/cases/')),'Do not request an independent CT case');
   assert.deepEqual(errors,[]);
   matches.push({initialRoom,initialEye,neutral,moved});
   await page.close();
  }
  if(ref){
   if(id==='lateral')for(const k of Object.keys(matches[0]))assert.notEqual(matches[0][k],matches[1][k],k);
   else assert.deepEqual(matches[0],matches[1],'Do not change the neighbouring projection');
  }
  console.log(wk?'WebKit':'Chromium',width,id,ref?'matched main comparison passed':'passed');
 }
}finally{await browser?.close();for(const s of servers)s.kill();}
