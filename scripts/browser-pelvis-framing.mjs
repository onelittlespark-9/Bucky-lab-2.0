import assert from 'node:assert/strict';

export async function checkPelvisFraming(hub){
 const practice=hub.locator('[data-pelvis-framing]');
 await practice.locator('summary').click();
 const image=practice.getByRole('img',{name:/Acquired AP pelvis/});
 const decoded=await image.evaluate(async el=>{await el.decode();return [el.currentSrc,el.naturalWidth,el.naturalHeight];});
 assert.deepEqual(decoded.slice(1),[656,499]);
 assert.equal(new URL(decoded[0]).pathname,'/clinical-reference/pelvis-ap.jpg');
 const guide=practice.locator('[data-display-guide]');
 await guide.waitFor({state:'attached'});
 assert.equal(await guide.getAttribute('x1'),'388');
 assert.equal(await practice.locator('[data-pelvis-landmarks], [data-pelvis-feedback]').count(),0);
 const submit=practice.getByRole('button',{name:'Check pelvis judgement'});
 assert.equal(await submit.isDisabled(),true);
 await practice.getByRole('radio').nth(1).check();
 await submit.click();
 const heading=practice.getByRole('heading',{name:'Correct: framing is not rotation'});
 assert.equal(await heading.evaluate(el=>el===document.activeElement),true);
 assert.equal(await practice.getByRole('radio').nth(1).isDisabled(),true);
 const landmarks=practice.locator('[data-pelvis-landmarks]');
 const trace=await landmarks.evaluate(el=>el.outerHTML);
 const offset=practice.getByRole('checkbox',{name:'Offset the display guide'});
 await offset.uncheck();
 assert.equal(await guide.getAttribute('x1'),'328');
 assert.equal(await guide.getAttribute('x2'),'328');
 assert.equal(await landmarks.evaluate(el=>el.outerHTML),trace);
 assert.equal(await image.evaluate(el=>el.currentSrc),decoded[0]);
 await offset.check();
 assert.equal(await guide.getAttribute('x1'),'388');
 assert.equal(await landmarks.evaluate(el=>el.outerHTML),trace);
 assert.ok(await practice.evaluate(el=>el.getBoundingClientRect().right<=window.innerWidth&&el.scrollWidth<=el.clientWidth+1));
 if(process.env.RECON_CAPTURE_DIR)await practice.screenshot({path:process.env.RECON_CAPTURE_DIR+'/pelvis-framing.png'});
}
