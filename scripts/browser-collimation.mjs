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

// Chromium uses browser-injected multitouch, including native pointer capture.
// WebKit has no CDP multitouch API: exercise the same pointer event sequence
// in its engine, plus the browser's native mouse path separately.
async function stretch(page,group,{dx=0,dy=0,cdpTouch,shrink=false}){
 await group.evaluate(el=>el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'}));
 const {x,y,width,height}=await group.boundingBox(),cx=x+width/2,cy=y+Math.min(height/2,200);
 const startX=shrink?Math.abs(dx)/2+9:9,startY=shrink?Math.abs(dy)/2+9:9;
 const points=t=>[{id:1,x:cx-startX-dx*t/2,y:cy-startY-dy*t/2},{id:2,x:cx+startX+dx*t/2,y:cy+startY+dy*t/2}];
 if(cdpTouch){
  const cdp=await page.context().newCDPSession(page);
  try{
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points(0)});
   for(let i=1;i<=5;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:points(i/5)});
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }finally{await cdp.detach();}
 }else{
  await group.evaluate((el,[start,end])=>{
   const capture=el.setPointerCapture;
   el.setPointerCapture=()=>{}; // Synthetic pointers do not have native capture.
   try{
    const dispatch=(type,pts)=>pts.forEach(({id,x,y})=>el.dispatchEvent(new PointerEvent(type,{bubbles:true,button:0,buttons:type==='pointerup'?0:1,pointerType:'touch',isPrimary:id===1,pointerId:id,clientX:x,clientY:y})));
    dispatch('pointerdown',start);dispatch('pointermove',end);dispatch('pointerup',end.slice(1));
    // A surviving finger must not translate the aperture.
    dispatch('pointermove',[{...end[0],x:end[0].x+20}]);dispatch('pointerup',end.slice(0,1));
   }finally{el.setPointerCapture=capture;}
  },[points(0),points(1)]);
 }
}

async function dragGrip(page,group,name,dx,dy,touch){
 const target=group.locator('[data-collimation-grip="'+name+'"]');
 await target.evaluate(el=>el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'}));
 const box=await target.boundingBox();
 assert.ok(box&&box.width>=42&&box.height>=42,'Each jaw and centre grip has a generous target');
 const x=box.x+box.width/2,y=box.y+box.height/2;
 if(touch){
  const cdp=await page.context().newCDPSession(page);
  try{
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x,y}]});
   for(let n=1;n<=5;n++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{id:1,x:x+dx*n/5,y:y+dy*n/5}]});
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }finally{await cdp.detach()}
 }else{
  await page.mouse.move(x,y);await page.mouse.down();
  await page.mouse.move(x+dx,y+dy,{steps:5});await page.mouse.up();
 }
}

// Reproduce a last sample arriving at pointerup after a coalesced move.
// Do not relax the native touch assertions below.
async function releaseGrip(group,name,dx,dy,type='pointerup'){
 await group.locator('[data-collimation-grip="'+name+'"]').evaluate((grip,{dx,dy,type})=>{
  const el=grip.closest('[data-testid="collimation-overlay"]'),rect=grip.getBoundingClientRect();
  const x=rect.x+rect.width/2,y=rect.y+rect.height/2,capture=el.setPointerCapture;
  const send=(target,event,clientX,clientY)=>target.dispatchEvent(new PointerEvent(event,
   {bubbles:true,button:0,buttons:event==='pointerdown'||event==='pointermove'?1:0,
    pointerId:41,pointerType:'touch',isPrimary:true,clientX,clientY}));
  el.setPointerCapture=()=>{};
  try{
   send(grip,'pointerdown',x,y);
   send(el,'pointermove',x+dx*.8,y+dy*.8);
   send(el,type,x+dx,y+dy);
  }finally{el.setPointerCapture=capture;}
 },{dx,dy,type});
}

// WebKit's synthetic PointerEvents are dispatched in one JS task. React may
// commit their controlled inputs after that task returns. Wait for the
// expected millimetres, not just any change or an arbitrary sleep. The
// native CDP path and all sizing/centring/exposure assertions stay strict.
async function settleSyntheticJaw(page,cdpTouch,axis,expected,tolerance=0){
 if(cdpTouch)return;
 const label='Collimation '+axis+' (mm)';
 try{
  await page.waitForFunction(({label,expected,tolerance})=>{
   const input=document.querySelector('input[aria-label="'+label+'"]');
   return input&&Math.abs(Number(input.value)-expected)<=tolerance;
  },{label,expected,tolerance},{timeout:2500});
 }catch(error){
  const actual=await page.getByLabel(label,{exact:true}).inputValue();
  throw new Error('Synthetic touch '+axis+': '+actual+' vs '+expected+' mm (tolerance '+tolerance+' mm)',{cause:error});
 }
}

export async function verifyTouchCollimation(page,cdpTouch=false){
 const adjust=page.getByRole('button',{name:'Adjust collimation',exact:true});
 await adjust.click();
 const group=page.getByTestId('collimation-overlay');
 assert.equal(await group.getByRole('button').count(),0,'No visible jaw arrows');
 const x=page.getByLabel('Collimation width (mm)',{exact:true}),y=page.getByLabel('Collimation height (mm)',{exact:true});
 const cx=page.getByLabel('Horizontal centring (mm)',{exact:true}),cy=page.getByLabel('Vertical centring (mm)',{exact:true});
 const centre=[await cx.inputValue(),await cy.inputValue()],expose=page.getByTestId('sim-expose'),room=page.getByTestId('regional-xray-room');
 const {width,height}=await group.boundingBox();
 const scale=(await room.getAttribute('aria-label')).startsWith('Chest ')?1.65:1;
 const expectedWidth=Math.round(Number(await x.getAttribute('max'))*.24*scale);
 const expectedHeight=Math.round(Number(await y.getAttribute('max'))*.22*scale);
 const console=page.getByTestId('technique-console');
 assert.ok(await console.getByRole('slider',{name:'Technique kVp',exact:true}).isVisible());
 assert.ok(await console.getByRole('slider',{name:'Technique mAs',exact:true}).isVisible());
 const current=console.getByRole('button',{name:'200 mA',exact:true,includeHidden:true});
 assert.equal(await current.isVisible(),false,'mA is hidden in the standard console');
 await console.getByText('Advanced settings',{exact:true}).click();
 assert.ok(await current.isVisible());
 assert.equal(await current.getAttribute('aria-pressed'),'true');
 await console.getByText('Advanced settings',{exact:true}).click();
 await stretch(page,group,{dx:width*.24,cdpTouch});
 await settleSyntheticJaw(page,cdpTouch,'width',expectedWidth,3);
 const initialWidth=Number(await x.inputValue());
 assert.ok(Math.abs(initialWidth-expectedWidth)<=3,`Horizontal spread: ${initialWidth} vs ${expectedWidth}`);
 assert.equal(await y.inputValue(),'0','Horizontal spread must not move the vertical jaws');
 assert.ok(await expose.isDisabled(),'Exposure with one jaw open must be blocked');
 await stretch(page,group,{dy:height*.22,cdpTouch});
 await settleSyntheticJaw(page,cdpTouch,'height',expectedHeight,3);
 assert.ok(Math.abs(Number(await y.inputValue())-expectedHeight)<=3,'Vertical spread must match physical detector height');
 assert.equal(Number(await x.inputValue()),initialWidth);
 assert.deepEqual([await cx.inputValue(),await cy.inputValue()],centre,'Pinching must not move the field centre');
 assert.equal(await room.getAttribute('data-collimation'),'open');
 const light=room.locator('[data-testid$="light-field"]'),stars=light.locator('.field-glints i');
 assert.ok(await stars.count()>4,'Open, illuminated field should show independently animated glints');
 const glow=await stars.evaluateAll(els=>els.map(el=>getComputedStyle(el).opacity));
 await page.waitForFunction(old=>[...document.querySelectorAll('.field-glints i')].filter((el,i)=>getComputedStyle(el).opacity!==old[i]).length>4,glow);
 const layer=page.getByTestId('room-3d-glints');
 if(await layer.isVisible()){
  const blank=await layer.evaluate(el=>{
   const c=document.createElement('canvas');c.width=el.width;c.height=el.height;return c.toDataURL();
  });
  await page.waitForFunction(old=>document.querySelector('[data-testid="room-3d-glints"]').toDataURL()!==old,blank);
  const frame=await layer.evaluate(el=>el.toDataURL());
  await page.waitForFunction(old=>document.querySelector('[data-testid="room-3d-glints"]').toDataURL()!==old,frame);
 }
 await page.emulateMedia({reducedMotion:'reduce'});
 assert.equal(await stars.first().evaluate(el=>getComputedStyle(el).animationName),'none');
 await page.emulateMedia({reducedMotion:null});
 await room.getByRole('button',{name:'Light on',exact:true}).click();
 assert.equal(await light.count(),0,'Lamp off must hide glow and glints');
 assert.ok(await expose.isEnabled(),'Lamp off does not close the jaws');
 await stretch(page,group,{dx:-width*.29,cdpTouch,shrink:true});
 await settleSyntheticJaw(page,cdpTouch,'width',0);
 assert.equal(await x.inputValue(),'0','Pinching inwards must completely close the paired jaws');
 assert.ok(Number(await y.inputValue())>0);
 assert.ok(await expose.isDisabled());
 await stretch(page,group,{dy:-height*.27,cdpTouch,shrink:true});
 await settleSyntheticJaw(page,cdpTouch,'height',0);
 await expectClosedCollimation(page);
 await room.getByRole('button',{name:'Light off',exact:true}).click();
 // The same visible grips work with one actual touch point or a mouse.
 await dragGrip(page,group,'right',27,0,cdpTouch);
 assert.ok(Number(await x.inputValue())>0,'A single pointer must open the horizontal jaws from closed');
 assert.equal(await y.inputValue(),'0');assert.ok(await expose.isDisabled());
 const widthAfterRight=await x.inputValue();
 await dragGrip(page,group,'bottom',0,26,cdpTouch);
 const size=[await x.inputValue(),await y.inputValue()];
 assert.equal(size[0],widthAfterRight,'Vertical resize must not move the horizontal shutters');
 assert.ok(Number(size[1])>0&&await expose.isEnabled());
 assert.deepEqual([await cx.inputValue(),await cy.inputValue()],centre,'Resizing must not re-centre the field');
 await dragGrip(page,group,'centre',22,13,cdpTouch);
 assert.notEqual(await cx.inputValue(),centre[0],'The marked centre translates the field');
 assert.notEqual(await cy.inputValue(),centre[1],'The centre can move on both axes');
 assert.deepEqual([await x.inputValue(),await y.inputValue()],size,'Centre drag must not resize the field');
 await dragGrip(page,group,'right',-65,0,cdpTouch);
 assert.equal(await x.inputValue(),'0','An edge drag can close its jaws completely');
 assert.equal(await y.inputValue(),size[1]);assert.ok(await expose.isDisabled());
 await dragGrip(page,group,'bottom',0,-65,cdpTouch);
 await expectClosedCollimation(page);
 await cx.fill(centre[0]);await cy.fill(centre[1]);
 await openCollimation(page,100,100);
 const overlay=await group.boundingBox();
 const pixelsPerMm=overlay.width/(Number(await x.getAttribute('max'))*scale);
 await releaseGrip(group,'right',-104*pixelsPerMm,0,'pointercancel');
 assert.ok(Math.abs(Number(await x.inputValue())-17)<=2,'A cancelled drag must retain the last move, not the cancellation coordinates');
 await x.fill('100');await cx.fill(centre[0]);
 await releaseGrip(group,'right',-104*pixelsPerMm,0);
 assert.equal(await x.inputValue(),'0','The release sample must close the remaining gap');
 assert.equal(await y.inputValue(),'100');
 assert.ok(await expose.isDisabled());
 await x.fill('0');await y.fill('0');await cx.fill(centre[0]);await cy.fill(centre[1]);
 await dragGrip(page,group,'corner',22,22,cdpTouch);
 assert.ok(Number(await x.inputValue())>0&&Number(await y.inputValue())>0,'Corner drag opens both jaws in one touch');
 assert.ok(await expose.isEnabled());
 await x.fill('0');await y.fill('0');
 if(scale===1.65){
  // Start with the full PA receptor. Pull the bottom alone to about row 343,
  // leaving the already-aligned superior edge at row zero.
  await openCollimation(page);
  const heightLimit=Number(await y.getAttribute('max'));
  const bound=async()=>{const a=Number(await y.inputValue()),c=heightLimit/2+Number(await cy.inputValue());return [c-a/2,c+a/2]};
  assert.deepEqual(await bound(),[0,430]);
  await dragGrip(page,group,'bottom',0,-87*height/(heightLimit*scale),cdpTouch);
  const [top,bottom]=await bound();
  assert.ok(Math.abs(top)<1,'Tightening the lower PA edge must not move the upper edge');
  assert.ok(Math.abs(bottom-343)<=2,'Lower PA edge must follow the finger without doubling the movement');
  assert.equal(await x.inputValue(),await x.getAttribute('max'));
  const review=page.getByTestId('pa-chest-field-review');
  if(await review.count()){
   assert.equal((await review.innerText()).match(/projected bounds within the field/g)?.length,2);
   assert.match(await review.innerText(),/0\.[5-9] cm below/);
   const extra=30*height/(heightLimit*scale);
   await dragGrip(page,group,'bottom',0,-extra,cdpTouch);
   assert.match(await review.innerText(),/base \(check the costophrenic angle\) outside/);
   assert.doesNotMatch(await review.innerText(),/apex outside/);
   await dragGrip(page,group,'bottom',0,extra,cdpTouch);
   assert.equal((await review.innerText()).match(/projected bounds within the field/g)?.length,2);
  }
  const [,exposedBottom]=await bound();
  await expose.click();
  const canvas=page.getByTestId('registered-detector').locator('canvas[data-render-state="exposed"]');
  await canvas.waitFor({timeout:45000});
  const last=await canvas.evaluate(c=>{
   const p=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
   let out=-1;
   for(let i=0;i<p.length;i+=4)if(p[i]>8)out=Math.floor(i/4/c.width);
   return out;
  });
  assert.ok(Math.abs(last+1-exposedBottom)<=1,'Exposed image must stop at the previewed bottom edge');
  await page.getByRole('button',{name:'Repeat / reposition',exact:true}).click();
  await cx.fill(centre[0]);await cy.fill(centre[1]);await x.fill('0');await y.fill('0');
 }
 await expectClosedCollimation(page);
}
