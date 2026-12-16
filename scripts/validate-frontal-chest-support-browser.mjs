import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium,webkit} from 'playwright';
import {expectStarterCollimation,openCollimation} from './browser-collimation.mjs';

const evidence=process.env.CHEST_SUPPORT_EVIDENCE;
const before=process.env.CHEST_SUPPORT_BASELINE;
const sites=[{name:'candidate',port:4223,dir:process.env.CHEST_SUPPORT_DIST??'dist'},
 ...(before?[{name:'baseline',port:4224,dir:before}]:[])];
const servers=sites.map(({port,dir})=>spawn(process.execPath,['node_modules/vite/bin/vite.js','preview',
 '--host','127.0.0.1','--port',String(port),'--strictPort','--bypass-lock','--outDir',dir],{stdio:'inherit'}));
let browser;
try{
 if(evidence)await mkdir(evidence,{recursive:true});
 for(const {port} of sites){
  let ready=false;
  for(let i=0;i<100&&!ready;i++){
   try{ready=(await fetch('http://127.0.0.1:'+port)).ok;}catch{}
   if(!ready)await new Promise(r=>setTimeout(r,250));
  }
  assert.ok(ready);
 }
 browser=process.env.BROWSER==='webkit'?await webkit.launch():await chromium.launch({
  executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox'],
 });
 for(const width of [390,1280])for(const [view,yaw,shift] of [['PA erect',-45,33.598],['AP',30,12.316]]){
  const output=[];
  for(const {name,port} of sites){
   const touch=width===390;
   const page=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:1,isMobile:touch,hasTouch:touch,reducedMotion:'reduce'});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   const activate=el=>touch?el.tap():el.click();
   const start=async()=>{
    await page.goto('http://127.0.0.1:'+port);
    await activate(page.getByRole('button',{name:'Radiography',exact:true}));
    const menu=page.locator('.exam-selection');
    await activate(menu.locator('.area-card').filter({has:page.getByText('Chest',{exact:true})}));
    await activate(menu.locator('.area-card').filter({has:page.getByText(view,{exact:true})}));
    await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>100);
    await expectStarterCollimation(page);
   };
   const workspace=page.getByTestId('regional-workspace'),room=page.getByTestId('room-3d-canvas');
   const change=page.getByRole('slider',{name:'Rotation (°)',exact:true});
   const correction=()=>workspace.getAttribute('data-chest-support-mm');
   const poses=[];
   for(const turned of [false,true]){
    await start();
    assert.equal(await correction(),name==='candidate'?'0.000':null);
    if(turned){
     const neutralRoom=await room.evaluate(c=>c.toDataURL());
     await change.fill(String(yaw));
     assert.equal(await change.inputValue(),String(yaw));
     assert.equal(await page.getByRole('slider',{name:'Horizontal position (mm)',exact:true}).inputValue(),'0');
     assert.equal(await page.getByRole('slider',{name:'Vertical position (mm)',exact:true}).inputValue(),'0');
     if(name==='candidate')assert.ok(Math.abs(Number(await correction())-shift)<.002);
     await page.waitForFunction(prev=>document.querySelector('[data-testid="room-3d-canvas"]').toDataURL()!==prev,neutralRoom);
     await expectStarterCollimation(page);
    }
    const roomFrame=await room.evaluate(c=>c.toDataURL());
    await activate(page.getByRole('button',{name:'Tube’s-eye only',exact:true}));
    const eye=page.getByTestId('tube-eye-viewport').locator('canvas');
    const wait=state=>page.waitForFunction(s=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState===s,state);
    await wait('positioning');
    const eyeFrame=await eye.evaluate(c=>c.toDataURL());
    await openCollimation(page,315,365);
    await activate(page.getByTestId('sim-expose'));
    await wait('exposed');
    assert.equal(await eye.getAttribute('data-display-orientation'),'clinical-frontal');
    assert.equal(await eye.getAttribute('data-display-flip'),view==='PA erect'?'true':'false');
    assert.ok(Number(await eye.getAttribute('data-attenuating-pixels'))>80000);
    const image=await eye.evaluate(c=>{
     const rgba=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
     return {frame:c.toDataURL(),firstRows:rgba.slice(0,c.width*4).every((v,i)=>i%4===3?v===255:v===8)};
    });
    assert.ok(image.firstRows,'Opening a smaller field must leave unirradiated detector rows');
    poses.push({roomFrame,eyeFrame,image:image.frame});
    if(evidence)for(const [tag,frame] of Object.entries(poses.at(-1)))await writeFile(
     `${evidence}/${width}-${view.replaceAll(' ','-')}-${name}-${turned?'turned':'neutral'}-${tag}.png`,Buffer.from(frame.split(',')[1],'base64'));
   }
   assert.deepEqual(errors,[]);
   output.push(poses);
   await page.close();
  }
  if(before){
   assert.deepEqual(output[0][0],output[1][0],'Neutral room, tube-eye and exposure must be byte-identical');
   for(const k of ['roomFrame','eyeFrame','image'])assert.notEqual(output[0][1][k],output[1][1][k]);
  }
  console.log(width,view,'neutral unchanged; turned exposure and shared correction',shift,'mm');
 }
}finally{await browser?.close();for(const s of servers)s.kill();}
