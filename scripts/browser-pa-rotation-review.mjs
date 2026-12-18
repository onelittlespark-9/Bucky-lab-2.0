import assert from 'node:assert/strict';

export async function verifyPaRotationReview(page,base){
 await page.goto(base);
 await page.getByRole('button',{name:'Learning',exact:true}).click();
 await page.locator('[data-learning-area="reporting"]').click();
 const hub=page.locator('.learning-hub');
 await hub.getByRole('button',{name:'3. Knowledge check',exact:true}).click();
 for(const id of ['chest-bases','elbow-second-view']){
  await hub.locator(`[data-review-case="${id}"]`).getByRole('button',{name:'Skip to next image case'}).click();
 }
 const review=hub.locator('[data-review-case="chest-adequacy"]');
 const original=review.locator('[data-review-primary] [data-state="ready"] canvas');
 await original.waitFor({timeout:45000});
 const pixels=await original.evaluate(c=>c.toDataURL());
 assert.equal(await review.locator('[data-evidence="pa-rotation"]').count(),0);
 assert.equal(await review.getByRole('button',{name:'Show simulator comparison'}).count(),0);
 const submit=review.getByRole('button',{name:'Submit review'});
 await review.getByRole('radio').nth(2).check();
 assert.ok(await submit.isDisabled());
 await review.getByRole('radio').nth(3).check();
 await submit.click();
 assert.equal(await review.locator('[data-evidence="pa-rotation"]').count(),0);
 await review.getByRole('button',{name:'Show simulator comparison'}).click();
 const overlays=review.locator('[data-evidence="pa-rotation"]');
 await overlays.nth(1).waitFor({timeout:45000});
 assert.equal(await overlays.count(),2);
 const examples=review.locator('.recon-pair canvas');
 assert.equal(await examples.nth(0).evaluate(c=>c.toDataURL()),pixels,'Overlay is separate from acquired pixels');
 assert.notEqual(await examples.nth(1).evaluate(c=>c.toDataURL()),pixels,'Actual acquisition changes when the model turns');
 assert.deepEqual(await review.getByTestId('pa-rotation-gaps').allTextContents(),[
  'Horizontal gaps, image left / right: 27.4 / 6.5 mm on the simulated detector.',
  'Horizontal gaps, image left / right: 16.7 / 17.1 mm on the simulated detector.',
 ]);
 assert.ok(await review.evaluate(el=>el.getBoundingClientRect().right<=innerWidth));
 if(process.env.PA_ROTATION_EVIDENCE)await review.locator('.recon-pair').screenshot({path:process.env.PA_ROTATION_EVIDENCE+'-'+page.viewportSize().width+'.png'});
 await review.getByRole('button',{name:'Hide simulator comparison'}).click();
 assert.equal(await overlays.count(),0);
}
