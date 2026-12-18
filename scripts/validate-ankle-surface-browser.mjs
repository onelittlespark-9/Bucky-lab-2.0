import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {expectStarterCollimation,openCollimation} from './browser-collimation.mjs';

const url='http://127.0.0.1:4228',out=process.env.ANKLE_SURFACE_EVIDENCE;
const local=process.env.ANKLE_SURFACE_BASE_URL;
const server=local?null:spawn(process.execPath,['node_modules/vite/bin/vite.js',...(process.env.BUCKY_DEV==='1'?[]:['preview']),'--host','127.0.0.1','--port','4228','--strictPort','--bypass-lock'],{stdio:'inherit'});
// Test uninterrupted skin in the unlit room canvas. The lamp intentionally
// washes out the RGB contrast used by the skin classifier below.
async function assertNoSkinHole(room){
 const largest=await room.evaluate(c=>{
  const {width:w,height:h}=c,rgba=c.getContext('2d').getImageData(0,0,w,h).data;
  const visited=new Uint8Array(w*h),queue=new Int32Array(w*h);
  for(let i=0;i<visited.length;i++){
   const j=i*4,r=rgba[j],g=rgba[j+1],b=rgba[j+2];
   visited[i]=Number(r>g+14&&r>b+25);
  }
  const flood=start=>{
   let head=0,tail=1;
   queue[0]=start;visited[start]=1;
   const visit=j=>{if(!visited[j]){visited[j]=1;queue[tail++]=j;}};
   while(head<tail){
    const j=queue[head++];
    if(j%w)visit(j-1);if(j%w<w-1)visit(j+1);
    if(j>=w)visit(j-w);if(j<w*(h-1))visit(j+w);
   }
   return tail;
  };
  // Ignore background connected to any canvas edge.
  for(let x=0;x<w;x++)for(const j of [x,(h-1)*w+x])if(!visited[j])flood(j);
  for(let y=0;y<h;y++)for(const j of [y*w,(y+1)*w-1])if(!visited[j])flood(j);
  let max=0;
  for(let i=0;i<visited.length;i++)if(!visited[i])max=Math.max(max,flood(i));
  return max;
 });
 // Allow isolated raster samples; a rejected filter left 32–78 visible CSS pixels.
 assert.ok(largest<=roomSamplesNoise,`Unexpected enclosed gap in the ankle room surface: ${largest} samples`);
}
const roomSamplesNoise=8;
let browser;
try{
 if(out)await mkdir(out,{recursive:true});
 let ready=false;
 for(let i=0;i<80&&!ready;i++){
  try{ready=(await fetch(local??url)).ok;}catch{}
  if(!ready)await new Promise(r=>setTimeout(r,250));
 }
 assert.ok(ready);
 browser=process.env.BROWSER==='webkit'?await webkit.launch():await chromium.launch({
  executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox'],
 });
 for(const width of [390,1280])for(const projection of ['AP','Mortise','Lateral']){
  const touch=width===390;
  const page=await browser.newPage({viewport:{width,height:840},hasTouch:touch,isMobile:touch,deviceScaleFactor:1});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const action=target=>touch?target.tap():target.click();
  await page.goto(local??url);
  await action(page.getByRole('button',{name:'Radiography',exact:true}));
  const exams=page.locator('.exam-selection');
  await action(exams.locator('.area-card').filter({has:page.getByText('Ankle',{exact:true})}));
  await action(exams.locator('.area-card').filter({has:page.getByText(projection,{exact:true})}));
  const room=page.getByTestId('room-3d-canvas');
  await page.waitForFunction(()=>Number(document.querySelector('[data-testid="room-3d-canvas"]')?.dataset.anatomyPixels)>0);
  await expectStarterCollimation(page);
  const before=await room.evaluate(c=>c.toDataURL());
  if(out)await room.screenshot({path:out+'/'+width+'-'+projection+'-neutral.png'});
  await page.getByRole('slider',{name:'Regional joint flexion',exact:true}).fill('20');
  await page.waitForFunction(previous=>document.querySelector('[data-testid="room-3d-canvas"]').toDataURL()!==previous,before);
  await expectStarterCollimation(page);
  // A fresh attempt now begins with a lit 64 mm field. Turn only the lamp
  // off, wait for the unlit pose to render, and leave the jaws unchanged.
  const lab=page.getByTestId('regional-xray-room');
  const lit=await room.evaluate(c=>c.toDataURL());
  await action(lab.getByRole('button',{name:'Light on',exact:true}));
  await page.waitForFunction(previous=>{
   const canvas=document.querySelector('[data-testid="room-3d-canvas"]');
   return canvas?.dataset.illuminatedPixels==='0'&&canvas.toDataURL()!==previous;
  },lit);
  await expectStarterCollimation(page);
  // This RGB continuity check is for solid skin. Bones intentionally
  // interrupt the skin colour in the translucent positioning preview.
  const opacity=page.getByRole('slider',{name:'Skin opacity',exact:true});
  const toggleSurface=async(name,value)=>{
   const previous=await room.evaluate(c=>c.toDataURL());
   await action(page.getByRole('button',{name,exact:true}));
   assert.equal(await opacity.inputValue(),value);
   await page.waitForFunction(image=>document.querySelector('[data-testid="room-3d-canvas"]').toDataURL()!==image,previous);
  };
  assert.equal(await opacity.inputValue(),'0.45','Ankle must start with translucent positioning skin');
  await toggleSurface('Show patient surface','1');
  await assertNoSkinHole(room);
  if(out)await room.screenshot({path:out+'/'+width+'-'+projection+'-room.png'});
  await toggleSurface('Translucent skin','0.45');
  await action(lab.getByRole('button',{name:'Light off',exact:true}));
  await action(page.getByRole('button',{name:'Tube’s-eye only',exact:true}));
  const wait=state=>page.waitForFunction(s=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.dataset.renderState===s,state);
  await wait('positioning');
  await openCollimation(page,170,230);
  await action(page.getByTestId('sim-expose'));
  await wait('exposed');
  const eye=page.getByTestId('tube-eye-viewport').locator('canvas');
  const data=await eye.evaluate(c=>{
   const q=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
   return {width:c.width,height:c.height,visible:q.filter((v,i)=>i%4===0&&v>85).length};
  });
  assert.equal(data.width,180);
  assert.equal(data.height,240);
  assert.ok(data.visible>1000,'The flexed ankle must expose visible anatomy');
  if(out)await eye.screenshot({path:out+'/'+width+'-'+projection+'-exposure.png'});
  await action(page.getByRole('button',{name:'Start fresh manual attempt',exact:true}));
  await expectStarterCollimation(page);
  assert.deepEqual(errors,[]);
  console.log(width+'px ankle '+projection,{detector:data});
  await page.close();
 }
}finally{await browser?.close();server?.kill();}
