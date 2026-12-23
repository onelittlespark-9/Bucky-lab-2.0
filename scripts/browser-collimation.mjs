import assert from 'node:assert/strict';

export async function expectClosedCollimation(page){
 const room=page.getByTestId('regional-xray-room');
 assert.equal(await room.getAttribute('data-collimation'),'closed');
 assert.equal(await page.getByLabel('Collimation width (mm)',{exact:true}).inputValue(),'0');
 assert.equal(await page.getByLabel('Collimation height (mm)',{exact:true}).inputValue(),'0');
 assert.ok(await page.getByTestId('sim-expose').isDisabled(),'Closed collimation must block exposure');
 assert.equal(await room.locator('[data-testid$="light-field"]').count(),0);
}

// Historical before/after comparators must measure with identical lamp
// footprints even when the two builds start with different apertures.
export async function closeCollimationForComparison(page){
 await page.getByLabel('Collimation width (mm)',{exact:true}).fill('0');
 await page.getByLabel('Collimation height (mm)',{exact:true}).fill('0');
 await expectClosedCollimation(page);
 await page.waitForFunction(()=>{
  const canvas=document.querySelector('[data-testid="room-3d-canvas"]');
  return !canvas||canvas.dataset.illuminatedPixels==='0';
 });
}

// The initial aperture now depends on acquisition mode. Keep the older
// exported name for callers, but assert the new requirements exactly.
export async function expectStarterCollimation(page){
 const room=page.getByTestId('regional-xray-room');
 await page.getByTestId('collimation-overlay').waitFor({state:'visible'});
 const manual=await page.getByRole('button',{name:'Manual exposure',exact:true}).getAttribute('aria-pressed')==='true';
 if(manual){await expectClosedCollimation(page);for(const axis of ['Horizontal','Vertical'])assert.equal(await page.getByLabel(axis+' centring (mm)',{exact:true}).inputValue(),'0');return;}
 const x=page.getByLabel('Collimation width (mm)',{exact:true}),y=page.getByLabel('Collimation height (mm)',{exact:true});
 const isPA=(await room.getAttribute('aria-label'))==='Chest X-ray room'&&await room.getByText('Chest · PA erect',{exact:true}).count()>0&&await page.getByTestId('regional-workspace').getAttribute('data-anatomy-source')==='radregistry-credited-candidate';
 const expected=isPA?['318','301']:[await x.getAttribute('max'),await y.getAttribute('max')];
 await page.waitForFunction(([w,h])=>document.querySelector('input[aria-label="Collimation width (mm)"]')?.value===w&&document.querySelector('input[aria-label="Collimation height (mm)"]')?.value===h,expected);
 assert.equal(await room.getAttribute('data-collimation'),'open');
 assert.ok(await page.getByTestId('sim-expose').isEnabled(),'Automatic setup should be exposure-ready');
 assert.equal(await page.getByLabel('Horizontal centring (mm)',{exact:true}).inputValue(),'0');
 assert.equal(await page.getByLabel('Vertical centring (mm)',{exact:true}).inputValue(),isPA?'-22':'0');
}

export async function openCollimation(page,width,height){
 // A no-argument request is the historical full-receptor test fixture.
 // Explicit dimensions preserve the learner's current centre.
 if(width===undefined&&height===undefined){
  await page.getByLabel('Horizontal centring (mm)',{exact:true}).fill('0');
  await page.getByLabel('Vertical centring (mm)',{exact:true}).fill('0');
 }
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
 const rect=await group.locator('[data-collimation-gesture-surface]').boundingBox();
 assert.ok(rect);
 const cx=rect.x+rect.width/2,cy=rect.y+rect.height/2;
 const startX=shrink&&dx!==0?rect.width/2-5:9,startY=shrink&&dy!==0?rect.height/2-5:9;
 if(shrink&&dx!==0)dx=2*(3-startX);
 if(shrink&&dy!==0)dy=2*(3-startY);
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
    const surface=el.querySelector('[data-collimation-gesture-surface]');
    const dispatch=(type,pts)=>pts.forEach(({id,x,y})=>(type==='pointerdown'?surface:el).dispatchEvent(new PointerEvent(type,{bubbles:true,button:0,buttons:type==='pointerup'?0:1,pointerType:'touch',isPrimary:id===1,pointerId:70+id,clientX:x,clientY:y})));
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
 await dragPoint(page,x,y,dx,dy,touch);
}
async function dragPoint(page,x,y,dx,dy,touch){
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

export async function verifyStarterDrag(page,cdpTouch=false){
 await expectStarterCollimation(page);
 // A small 64 mm field is a regression fixture, no longer a mode default.
 await page.getByLabel('Horizontal centring (mm)',{exact:true}).fill('0');
 await page.getByLabel('Vertical centring (mm)',{exact:true}).fill('0');
 await openCollimation(page,64,64);
 const room=page.getByTestId('regional-xray-room'),light=room.locator('[data-testid$="light-field"]');
 const pad=page.getByTestId('patient-position-pad'),coordinates=page.getByTestId('patient-position-tools').locator('output');
 const eye=page.getByTestId('tube-eye-viewport').locator('canvas'),beforePose=await eye.evaluate(c=>c.toDataURL());
 await pad.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
 const padBox=await pad.boundingBox();assert.ok(padBox);
 await dragPoint(page,padBox.x+padBox.width/2,padBox.y+padBox.height/2,18,-15,cdpTouch);
 await page.waitForFunction(old=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.toDataURL()!==old,beforePose);
 assert.notEqual(await coordinates.innerText(),'0 / 0 mm');
 assert.equal(await page.getByLabel('Collimation width (mm)',{exact:true}).inputValue(),'64');
 assert.equal(await page.getByLabel('Collimation height (mm)',{exact:true}).inputValue(),'64');
 assert.equal(await page.getByLabel('Horizontal centring (mm)',{exact:true}).inputValue(),'0');
 assert.equal(await page.getByLabel('Vertical centring (mm)',{exact:true}).inputValue(),'0');
 // Restore identical pose for the subsequent existing jaw-motion assertions.
 const details=page.getByText('Positioning adjustments',{exact:true});
 const group=details.locator('..');
 if(!await group.evaluate(el=>el.open))await details.click();
 const px=page.getByLabel(/^(Patient horizontal translation|Horizontal position) \(mm\)/);
 const py=page.getByLabel(/^(Patient vertical translation|Vertical position) \(mm\)/);
 await px.fill('0');await py.fill('0');
 if((await room.getAttribute('aria-label'))==='Elbow X-ray room')await details.click();
 await page.waitForFunction(old=>document.querySelector('[data-testid="tube-eye-viewport"] canvas')?.toDataURL()===old,beforePose);
 assert.ok(await light.isVisible(),'The lamp is already on, no setup button required');
 const x=page.getByLabel('Collimation width (mm)',{exact:true}),y=page.getByLabel('Collimation height (mm)',{exact:true});
 const cx=page.getByLabel('Horizontal centring (mm)',{exact:true}),cy=page.getByLabel('Vertical centring (mm)',{exact:true});
 const box=async()=>{
  await light.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  return light.boundingBox();
 };
 let r=await box();
 const overlay=page.getByTestId('collimation-overlay'),outer=await overlay.boundingBox();
 assert.ok(outer);
 const sx=outer.x+outer.width*.16,sy=r.y+r.height/2;
 assert.equal(await page.evaluate(([x,y])=>!!document.elementFromPoint(x,y)?.closest('.collimation-overlay'),[sx,sy]),false,'Blank detector space must not catch touch');
 if(cdpTouch){
  const top=await page.evaluate(()=>scrollY);
  const cdp=await page.context().newCDPSession(page);
  try{
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:sx,y:sy}]});
   for(let i=1;i<=10;i++){
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{id:1,x:sx,y:sy-11*i}]});
    await new Promise(r=>setTimeout(r,20));
   }
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }finally{await cdp.detach();}
  await page.waitForFunction(y=>scrollY>y+25,top);
  assert.deepEqual([await cx.inputValue(),await cy.inputValue(),await x.inputValue(),await y.inputValue()],['0','0','64','64']);
  r=await box();
 }
 await dragPoint(page,r.x+r.width*.61,r.y+r.height*.57,27,19,cdpTouch);
 assert.ok(Number(await cx.inputValue())>0&&Number(await cy.inputValue())>0,'One finger inside the starter must move down/right');
 r=await box();
 const before=[Number(await cx.inputValue()),Number(await cy.inputValue())];
 await dragPoint(page,r.x+r.width*.38,r.y+r.height*.41,-42,-32,cdpTouch);
 assert.ok(Number(await cx.inputValue())<0&&Number(await cy.inputValue())<0,'The same field moves up/left');
 assert.ok(before.every(v=>v>0));
 assert.deepEqual([await x.inputValue(),await y.inputValue()],['64','64'],'Moving from the interior keeps both jaw dimensions');

 // Verify actual borders (not only the centre of the grab targets).
 for(const [axis,sign] of [['x',-1],['x',1],['y',-1],['y',1]]){
  r=await box();
  const previous=[Number(await x.inputValue()),Number(await y.inputValue())];
  await dragPoint(page,r.x+r.width*(axis==='x'?(sign<0?.01:.99):.5),r.y+r.height*(axis==='y'?(sign<0?.01:.99):.5),axis==='x'?sign*12:0,axis==='y'?sign*12:0,cdpTouch);
  const next=[Number(await x.inputValue()),Number(await y.inputValue())],i=axis==='x'?0:1;
  assert.ok(next[i]>previous[i],axis+' '+sign+' border must resize');
  assert.equal(next[1-i],previous[1-i],'Edge drag must leave the other axis alone');
 }
 // Enlarged field: explicitly drag clear of the crosshair, not only its hit target.
 r=await box();
 const oldCentre=[Number(await cx.inputValue()),Number(await cy.inputValue())],oldSize=[await x.inputValue(),await y.inputValue()];
 await dragPoint(page,r.x+r.width*.21,r.y+r.height*.27,18,13,cdpTouch);
 assert.ok(Number(await cx.inputValue())>oldCentre[0]&&Number(await cy.inputValue())>oldCentre[1]);
 assert.deepEqual([await x.inputValue(),await y.inputValue()],oldSize);
 await cx.fill('0');await cy.fill('0');await x.fill('0');await y.fill('0');
 await expectClosedCollimation(page);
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
 const group=page.getByTestId('collimation-overlay');
 await group.waitFor({state:'visible'});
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
 // Close past the opposite blade, not by an assumed number of screen
 // pixels. The actual viewport, detector aspect and physical span vary
 // by engine; a short movement is still a valid partially open field.
 const jaws=async(axis,name,value)=>{
  const overlay=await group.boundingBox();
  assert.ok(overlay);
  const pixelSpan=Number(await value.inputValue())/(Number(await value.getAttribute('max'))*scale)*(axis==='x'?overlay.width:overlay.height);
  const overshoot= -(Math.ceil(pixelSpan)+16);
  await dragGrip(page,group,name,axis==='x'?overshoot:0,axis==='y'?overshoot:0,cdpTouch);
  await page.waitForFunction(dim=>document.querySelector('input[aria-label="Collimation '+dim+' (mm)"]')?.value==='0',
   axis==='x'?'width':'height',{timeout:2000});
 };
 await jaws('x','right',x);
 assert.equal(await x.inputValue(),'0','An edge drag can close its jaws completely');
 assert.equal(await y.inputValue(),size[1]);assert.ok(await expose.isDisabled());
 await jaws('y','bottom',y);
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
