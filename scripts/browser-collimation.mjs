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

// Use real touch input in mobile Chromium, mouse in desktop Chromium/WebKit.
export async function dragJaw(page,side,dx,dy,touch=false){
 const grip=page.getByRole('button',{name:`Drag ${side} collimator jaw`,exact:true});
 await grip.evaluate(el=>el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'}));
 const box=await grip.boundingBox();
 assert.ok(box,'Collimator grip is not visible');
 const x=box.x+box.width/2,y=box.y+box.height/2;
 if(touch){
  const cdp=await page.context().newCDPSession(page);
  try{
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
   for(let i=1;i<=5;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*i/5,y:y+dy*i/5}]});
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }finally{await cdp.detach();}
 }else{
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x+dx,y+dy,{steps:6});
  await page.mouse.up();
 }
}
export async function verifyDragCollimation(page,touch=false){
 const adjust=page.getByRole('button',{name:'Adjust collimation',exact:true});
 await adjust.click();
 const group=page.getByTestId('collimation-overlay');
 assert.equal(await group.getByRole('button').count(),4);
 const x=page.getByLabel('Collimation width (mm)',{exact:true}),y=page.getByLabel('Collimation height (mm)',{exact:true});
 const cx=page.getByLabel('Horizontal centring (mm)',{exact:true}),cy=page.getByLabel('Vertical centring (mm)',{exact:true});
 assert.equal(await x.getAttribute('type'),'number');
 assert.equal(await y.getAttribute('type'),'number');
 const centre=[await cx.inputValue(),await cy.inputValue()];
 const expose=page.getByTestId('sim-expose');
 const room=page.getByTestId('regional-xray-room');
 const {width,height}=await group.boundingBox();
 const scale=(await room.getAttribute('aria-label')).startsWith('Chest ')?1.65:1;
 const expectedWidth=Math.round(Number(await x.getAttribute('max'))*.24*scale);
 const expectedHeight=Math.round(Number(await y.getAttribute('max'))*.22*scale);
 await dragJaw(page,'right',width*.12,0,touch);
 const initialWidth=Number(await x.inputValue());
 assert.ok(Math.abs(initialWidth-expectedWidth)<=3,'Horizontal drag must match physical detector width');
 assert.equal(await y.inputValue(),'0','Horizontal drag must not move the vertical jaws');
 assert.ok(await expose.isDisabled(),'Exposure with one jaw open must be blocked');
 await dragJaw(page,'top',0,-height*.11,touch);
 assert.ok(Math.abs(Number(await y.inputValue())-expectedHeight)<=3,'Vertical drag must match physical detector height');
 assert.equal(Number(await x.inputValue()),initialWidth);
 assert.deepEqual([await cx.inputValue(),await cy.inputValue()],centre,'Paired jaws must not move the field centre');
 assert.equal(await room.getAttribute('data-collimation'),'open');
 const light=room.locator('[data-testid$="light-field"]');
 assert.equal(await light.count(),1);
 assert.equal(await light.locator('.field-glints').count(),1,'Open, illuminated field should show glints');
 await page.emulateMedia({reducedMotion:'reduce'});
 assert.equal(await light.locator('.field-glints').evaluate(el=>getComputedStyle(el).animationName),'none');
 await page.emulateMedia({reducedMotion:null});
 await room.getByRole('button',{name:'Light on',exact:true}).click();
 assert.equal(await light.count(),0,'Lamp off must hide glow and glints');
 assert.equal(await group.getByRole('button').count(),4,'Jaws remain editable with lamp off');
 assert.ok(await expose.isEnabled(),'Lamp off does not close the jaws');
 await room.getByRole('button',{name:'Light off',exact:true}).click();
 assert.equal(await light.count(),1);
 const right=group.getByRole('button',{name:'Drag right collimator jaw'});
 await right.press('ArrowLeft');
 assert.equal(Number(await x.inputValue()),initialWidth-1,'Arrow key should set exact 1 mm increments');
 await dragJaw(page,'right',-width*.18,0,touch);
 await expectClosedAxis();
 async function expectClosedAxis(){
  assert.equal(await x.inputValue(),'0','Dragging inwards must close the paired jaws completely');
  assert.ok(Number(await y.inputValue())>0);
  assert.ok(await expose.isDisabled());
  assert.equal(await light.count(),0);
 }
 await group.getByRole('button',{name:'Drag top collimator jaw'}).press('Home');
 await expectClosedCollimation(page);
}
