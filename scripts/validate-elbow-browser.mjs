import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
const port=4173,url='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',String(port),'--strictPort'],{stdio:'inherit'});
let browser;
try{
 for(let i=0;i<80;i++){try{if((await fetch(url)).ok)break}catch{}await new Promise(r=>setTimeout(r,250));}
 browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:1,hasTouch:true});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto(url);
 await page.getByRole('button',{name:'Radiography',exact:true}).click();
 await page.locator('.area-card').filter({hasText:'Elbow'}).first().click();
 await page.locator('.area-card').filter({hasText:'Lateral'}).click();
 await page.getByRole('button',{name:'Expose skeletal model'}).waitFor();
 await page.waitForFunction(()=>{const c=document.querySelector('canvas');return c&&c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3&&v===255)});
 const read=()=>page.locator('canvas').evaluate(c=>c.toDataURL());
 const initial=await read();
 const slider=page.getByLabel(/Elbow flexion/);
 await slider.fill('0');
 await page.waitForFunction(s=>document.querySelector('canvas').toDataURL()!==s,initial);
 const extended=await read();
 await slider.fill('90');
 await page.waitForFunction(s=>document.querySelector('canvas').toDataURL()!==s,extended);
 await mkdir('browser-artifacts',{recursive:true});
 await page.screenshot({path:'browser-artifacts/elbow-lateral-position.png',fullPage:true});
 await page.getByRole('button',{name:'Expose skeletal model'}).click();
 await page.getByLabel('Simulated skeletal radiograph').waitFor();
 await page.waitForFunction(s=>document.querySelector('canvas').toDataURL()!==s,initial);
 const image=await page.locator('canvas').evaluate(c=>{const a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;return [...a].filter((v,i)=>i%4===0&&v>60).length});
 if(image<30)throw Error('Skeletal radiograph has insufficient bone-bearing pixels');
 await page.screenshot({path:'browser-artifacts/elbow-lateral-exposure.png',fullPage:true});
 if(errors.length)throw Error(errors.join('\n'));
 console.log('Mobile browser: real mesh loaded, flexion controls changed the surface, exposure produced bone-bearing pixels.');
}finally{await browser?.close();server.kill();}
