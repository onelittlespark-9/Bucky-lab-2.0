import assert from 'node:assert/strict';

export async function verifyPaFieldReview(hub,capture){
 const chest=hub.locator('[data-review-case="chest-lower-field"]');
 const image=chest.locator('[data-review-primary] [data-state="ready"] canvas');
 await image.waitFor();
 assert.match(await chest.innerText(),/Case 5 of 7/);
 assert.equal(await chest.locator('[data-review-feedback],[data-evidence],[data-comparison-cue]').count(),0);
 const breathe=chest.getByRole('button',{name:'Show breathing comparison'});
 assert.equal(await breathe.count(),0,'Breathing example must not reveal answers');
 const submit=chest.getByRole('button',{name:'Submit review'});
 assert.equal(await submit.isDisabled(),true);
 await chest.getByRole('radio').nth(0).check();
 assert.equal(await submit.isDisabled(),true);
 await chest.getByRole('radio').nth(4).check();await submit.click();
 const feedback=chest.locator('[data-review-feedback]');
 assert.equal((await feedback.innerText()).match(/Correct\./g)?.length,2);
 assert.equal(await breathe.count(),0,'See the simulator comparison first');
 const score=await chest.locator(':scope > small').first().innerText();
 const citation=feedback.getByRole('link',{name:/Cambridge clinical comparison/});
 assert.match(await citation.getAttribute('href'),/cambridge\.org.*#page=3/);
 await chest.getByRole('button',{name:'Show simulator comparison'}).click();
 const narrowed=chest.locator('[data-recon="chest-lower-tight"][data-state="ready"] canvas');
 await narrowed.waitFor();
 assert.equal(await chest.locator('[data-evidence]').count(),2);
 assert.equal(await chest.locator('[data-review-primary] [data-evidence]').count(),0);
 assert.match(await chest.locator('[data-comparison-cue]').innerText(),/diaphragm does not move/);
 for(const [frame,full] of [[image,true],[narrowed,false]]){
  const result=await frame.evaluate(c=>{
   const {width,height}=c,p=c.getContext('2d').getImageData(0,0,width,height).data;
   let lower=0,central=0,last=-1;
   for(let i=0;i<width*height;i++)if(p[i*4]>20){
    const y=Math.floor(i/width);
    if(y>=343)lower++;
    if(y>90&&y<310)central++;
    last=y;
   }
   return {width,height,lower,central,last};
  });
  assert.deepEqual([result.width,result.height],[350,430]);
  assert.ok(result.central>35000,'Both real images contain the same main chest anatomy');
  assert.ok(full?result.lower>15000:result.lower===0,'Raised edge removes signal only from the indicated lower band');
  if(!full)assert.equal(result.last,342);
 }
 const lines=await chest.locator('[data-evidence] line').evaluateAll(x=>x.map(el=>Number(el.getAttribute('y1'))));
 assert.ok(lines.length===2&&lines.every(y=>Math.abs(y-100*343/430)<1e-8));
 if(capture) await chest.locator('.recon-pair').screenshot({path:capture});
 await breathe.click();
 const pair=chest.locator('[data-pa-breathing]');
 const frames=pair.getByRole('img');
 assert.equal(await frames.count(),2);
 const boxes=[];
 for(const [i,label] of ['expiration','inspiration'].entries()){
  const frame=frames.nth(i);
  await frame.evaluate(img=>img.decode());
  assert.deepEqual(await frame.evaluate(img=>[img.naturalWidth,img.naturalHeight]),[437,440]);
  assert.match(await frame.getAttribute('src'),new RegExp('/'+label+'[.]png$'));
  boxes.push(await frame.boundingBox());
 }
 assert.ok(boxes.every(b=>b.width>=100),'Both frames should be legible on a phone');
 assert.ok(boxes[0].x<boxes[1].x&&Math.abs(boxes[0].y-boxes[1].y)<2,'Frames must stay side by side');
 assert.match(await pair.getByRole('link',{name:/Santibanez/}).getAttribute('href'),/PMC13418388\/#fig3$/);
 assert.match(await pair.getByRole('link',{name:'CC BY 4.0'}).getAttribute('href'),/creativecommons.org\/licenses\/by\/4.0\//);
 assert.equal(await chest.locator(':scope > small').first().innerText(),score,'Opening evidence cannot change first-attempt scoring');
 if(capture)await pair.screenshot({path:capture.replace(/[.]png$/,'-breathing.png')});
 await chest.getByRole('button',{name:'Hide breathing comparison'}).click();
 assert.equal(await pair.isVisible(),false);
 return chest;
}
