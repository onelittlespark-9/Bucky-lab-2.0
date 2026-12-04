import assert from 'node:assert/strict';

export async function expectClosedCollimation(page){
 const room=page.getByTestId('regional-xray-room');
 assert.equal(await room.getAttribute('data-collimation'),'closed');
 assert.equal(await page.getByLabel('Collimation width (mm)',{exact:true}).inputValue(),'0');
 assert.equal(await page.getByLabel('Collimation height (mm)',{exact:true}).inputValue(),'0');
 assert.ok(await page.getByTestId('sim-expose').isDisabled(),'Closed collimation must block exposure');
 assert.equal(await room.locator('[data-testid$="light-field"]').count(),0);
}

export async function openCollimation(page,width,height){
 const x=page.getByLabel('Collimation width (mm)',{exact:true});
 const y=page.getByLabel('Collimation height (mm)',{exact:true});
 await x.fill(String(width??await x.getAttribute('max')));
 if(await y.inputValue()==='0')assert.ok(await page.getByTestId('sim-expose').isDisabled(),'Opening only one jaw must not expose');
 await y.fill(String(height??await y.getAttribute('max')));
 assert.equal(await page.getByTestId('regional-xray-room').getAttribute('data-collimation'),'open');
}
