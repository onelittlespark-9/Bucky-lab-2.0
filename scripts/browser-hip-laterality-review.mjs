import assert from 'node:assert/strict';

export async function verifyHipLateralityReview(hub){
  const c=hub.locator('[data-review-case="hip-laterality"]');
  assert.match(await c.innerText(),/Case 8 of 8/);
  const primary=c.locator('[data-review-primary]');
  const canvas=primary.locator('[data-recon="hip-ap-marker"][data-state="ready"] canvas');
  await canvas.waitFor();
  const original=await canvas.evaluate(e=>{
    const pixels=e.getContext('2d').getImageData(0,0,e.width,e.height).data;
    return {dimensions:[e.width,e.height],pixels:e.toDataURL(),bright:pixels.filter((v,i)=>i%4===0&&v>60).length};
  });
  assert.deepEqual(original.dimensions,[240,300]);
  assert.ok(original.bright>1000);
  assert.equal(await primary.locator('[data-teaching-marker="R"]').count(),1);
  assert.equal(await c.locator('[data-review-feedback], [data-teaching-marker="L"]').count(),0);
  await c.getByRole('button',{name:'Read image description'}).click();
  assert.match(await primary.innerText(),/marker displayed on the image reads R/);
  await c.getByRole('radio').nth(2).check();
  assert.ok(await c.getByRole('button',{name:'Submit review'}).isDisabled());
  await c.getByRole('radio').nth(4).check();
  await c.getByRole('button',{name:'Submit review'}).click();
  assert.match(await c.locator('[data-review-feedback]').innerText(),/cannot tell you whether the wrong side was exposed or the wrong marker was used/);
  assert.match(await c.getByRole('link',{name:/Society of Radiographers/}).getAttribute('href'),/sor\.org/);
  await c.getByRole('button',{name:'Show simulator comparison'}).click();
  const pair=c.locator('.recon-pair');
  await pair.locator('[data-teaching-marker="L"]').waitFor();
  assert.equal(await pair.locator('[data-teaching-marker="R"]').count(),1);
  assert.match(await c.locator('[data-comparison-cue]').innerText(),/independent verification/);
  for(const detector of await pair.locator('canvas').all()){
    assert.equal(await detector.evaluate(e=>e.toDataURL()),original.pixels,'The scenario overlay must not alter any acquired pixels');
  }
  return c;
}
