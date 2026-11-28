// Exercise the learner's PA chest route with tube and detector settings held fixed.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';

const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE});
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 const requests=new Set(),errors=[];
 page.on('request',request=>requests.add(new URL(request.url()).pathname));
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto(process.env.BASE_URL??'http://127.0.0.1:4173');
 await page.getByRole('button',{name:'Enter X-ray room'}).click();
 const exams=page.locator('.exam-selection');
 await exams.getByRole('searchbox').fill('chest');
 await exams.locator('.area-card').click();
 await exams.getByRole('button',{name:'Chest PA erect Open positioning workspace'}).click();
 await page.getByRole('button',{name:'Tube’s-eye only',exact:true}).click();
 const frame=page.getByTestId('registered-detector');
 const pose=page.getByLabel('Regional skeletal positioning surface');
 const image=page.getByLabel('Regional skeletal radiograph');
 await mkdir('browser-artifacts',{recursive:true});

 async function capture(label){
  await page.waitForFunction(()=>{
   const c=document.querySelector('canvas[aria-label="Regional skeletal positioning surface"]');
   return c&&c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3&&v===255);
  });
  await frame.screenshot({path:'browser-artifacts/chest-'+label+'-pose.png'});
  const surface=await profile(pose);
  await page.getByTestId('sim-expose').click();
  await image.waitFor();
  const radiograph=await profile(image);
  await image.screenshot({path:'browser-artifacts/chest-'+label+'-radiograph.png'});
  return {surface,radiograph};
 }
 // Sample interior columns independently so lateral detail is retained while matching landmarks.
 function profile(canvas){
  return canvas.evaluate(c=>{
   const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
   const levels=new Set(),rows=[];
   for(let y=0;y<c.height;y++){
    const row=[];
    for(let x=Math.floor(c.width*.3);x<c.width*.7;x+=4){
     const i=(y*c.width+x)*4,value=pixels[i]*pixels[i+3]/255;
     levels.add(value);row.push(value);
    }
    rows.push(row);
   }
   return {rows,levels:levels.size};
  });
 }
 function upwardShift(before,after,expected){
  const a=before.rows,b=after.rows;
  assert.equal(b.length,a.length);
  assert.ok(before.levels>=20&&after.levels>=20,'Insufficient grey levels');
  let bestShift=0,best=Infinity;
  for(let shift=-Math.ceil(expected*1.6);shift<=Math.ceil(expected*1.6);shift++){
   let difference=0;
   for(let y=Math.floor(a.length*.35);y<a.length*.7;y++)
    for(let x=0;x<a[y].length;x++)difference+=Math.abs(a[y][x]-b[y-shift][x]);
   if(difference<best){best=difference;bestShift=shift}
  }
  assert.ok(bestShift>=expected*.9&&bestShift<=expected*1.35,'Unexpected superior translation: '+bestShift+' px for '+expected.toFixed(1)+' px at the detector plane');
  return bestShift;
 }
 const baseline=await capture('baseline');
 await page.getByRole('button',{name:'Position patient',exact:true}).click();
 const fraction=await page.getByTestId('physical-receptor').evaluate(el=>el.getBoundingClientRect().height/el.parentElement.getBoundingClientRect().height);
 await page.getByLabel('Vertical position (mm)').fill('60');
 const shifted=await capture('superior-60mm');
 const detectorHeight=430;
 const poseShift=upwardShift(baseline.surface,shifted.surface,60*baseline.surface.rows.length*fraction/detectorHeight);
 const exposureShift=upwardShift(baseline.radiograph,shifted.radiograph,60*baseline.radiograph.rows.length/detectorHeight);
 for(const ext of ['bin','json'])assert.ok(requests.has('/anatomy/regional/chest.'+ext),'Missing registered chest '+ext);
 assert.ok(![...requests].some(path=>path.endsWith('/volume.i16.gz')),'PA chest loaded a separate CT acquisition');
 assert.deepEqual(errors,[]);
 console.log('PA chest +60 mm: tube-eye landmarks moved up '+poseShift+' pixels and radiograph landmarks moved up '+exposureShift+' pixels.');
}finally{await browser.close()}
