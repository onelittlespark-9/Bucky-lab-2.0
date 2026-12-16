import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mkdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {chromium,webkit,type Browser} from 'playwright';
import {openCollimation} from './browser-collimation.mjs';
import {decodeRegionalMesh,poseRegionalMesh,withRegionalEnvelope} from '../src/core/regional-mesh';
import {projectElbow,type ElbowModel,type ElbowSettings} from '../src/core/mesh-elbow';

const url='http://127.0.0.1:4195',dist=process.env.ANKLE_DIST??'dist';
const out=process.env.ANKLE_EVIDENCE??'browser-artifacts/ankle-scatter';
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4195','--strictPort','--bypass-lock','--outDir',dist],{stdio:'inherit'});
let browser:Browser|undefined;
try{
 await mkdir(out,{recursive:true});
 let ready=false;
 for(let i=0;i<100&&!ready;i++){try{ready=(await fetch(url)).ok}catch{}if(!ready)await new Promise(r=>setTimeout(r,200));}
 assert.ok(ready);
 const wk=process.env.BROWSER==='webkit';
 browser=wk?await webkit.launch({headless:true}):await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--disable-webgl','--disable-gpu','--no-sandbox']});
 const root=dist+'/anatomy/regional/ankle';
 const bytes=Uint8Array.from(readFileSync(root+'.bin'));
 const source=withRegionalEnvelope({...decodeRegionalMesh(bytes.buffer),registration:JSON.parse(readFileSync(root+'.json','utf8'))});
 const empty:ElbowModel={triangles:[],medial:[0,0,0],lateral:[0,0,0]};
 const capture:ElbowSettings={view:'AP',rotation:0,patientX:0,patientY:0,flexion:0,sidCm:110,kVp:60,mAs:3,tubeAngleDeg:0,
  field:{x:0,y:0,width:180,height:240},detector:{grid:false,seed:2,scatterStrength:.08}};
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:844},isMobile:width===390,hasTouch:width===390,deviceScaleFactor:1,reducedMotion:'reduce'});
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  for(const view of ['AP','Mortise','Lateral']){
   await page.goto(url);
   await page.getByRole('button',{name:'Radiography',exact:true}).click();
   const selector=page.locator('.exam-selection');
   await selector.locator('.area-card').filter({has:page.getByText('Ankle',{exact:true})}).click();
   await selector.locator('.area-card').filter({has:page.getByText(view,{exact:true})}).click();
   await page.waitForFunction(()=>document.querySelector('[data-testid="regional-workspace"]')?.getAttribute('data-anatomy-state')==='ready');
   await page.getByRole('button',{name:'Tube’s-eye only',exact:true}).click();
   await openCollimation(page);
   await page.getByTestId('sim-expose').click();
   const frame=page.getByTestId('tube-eye-viewport').locator('canvas');
   await page.waitForFunction(()=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.getAttribute('data-render-state')==='exposed');
   const got=await frame.evaluate(c=>{
    const a=c as HTMLCanvasElement;
    return Array.from(a.getContext('2d')!.getImageData(0,0,a.width,a.height).data.filter((_,i)=>i%4===0));
   });
   assert.equal(got.length,180*240);
   const posed=poseRegionalMesh(source,'Ankle',view,0,0,0);
   const expected=(scatterModel?:'transmitted-single-scatter')=>projectElbow(empty,{...capture,detector:{...capture.detector!,scatterModel}},posed,{width:180,height:240});
   const corrected=expected(view==='Lateral'?undefined:'transmitted-single-scatter').radiograph;
   const differences=got.reduce((sum,v,i)=>sum+Number(Math.abs(v-corrected[i*4]!)>1),0);
   assert.ok(differences<=20,`${width} ${view}: ${differences} acquired samples differ from the routed detector`);
   if(view!=='Lateral'){
    const old=expected().radiograph;
    assert.ok(got.reduce((sum,v,i)=>sum+Number(Math.abs(v-old[i*4]!)>=8),0)>3500,'Browser must not fall back to old ankle response');
   }
   await frame.screenshot({path:`${out}/${wk?'webkit':'chromium'}-${width}-${view}.png`});
   console.log(width,view,'routed exposure agrees with independent source-pose render');
  }
  assert.deepEqual(errors,[]);
  await page.close();
 }
}finally{await browser?.close();server.kill();}
