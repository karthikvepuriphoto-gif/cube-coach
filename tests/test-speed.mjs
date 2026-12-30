export async function runSpeedChecks({browser,targetUrl,ok,checkLayoutHealth,shotsDir}){
 const viewports=[
  {name:'iphone-portrait',width:390,height:844,isMobile:true,size:3},
  {name:'iphone-landscape',width:844,height:390,isMobile:true,size:2},
  {name:'ipad-portrait',width:820,height:1180,isMobile:false,size:2},
  {name:'ipad-landscape',width:1180,height:820,isMobile:false,size:3},
 ];
 for(const [vi,vp] of viewports.entries()){
  const N=vp.size, label='speed '+vp.name+' '+N+'x'+N;
  const ctx=await browser.newContext({viewport:{width:vp.width,height:vp.height},hasTouch:true,isMobile:vp.isMobile,reducedMotion:'reduce'});
  const page=await ctx.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto(targetUrl,{waitUntil:'networkidle'});
  await page.waitForSelector('#cubeNet .sticker-cell');
  await page.click('.size-btn[data-size="'+N+'"]');
  await page.click('#btnResetInput');

  const cell=i=>page.locator('#cubeNet .sticker-cell[data-idx="'+i+'"]');
  const color=i=>cell(i).getAttribute('data-color');
  const active=()=>page.locator('#cubeNet .auto-cycling').evaluateAll(els=>els.map(e=>Number(e.dataset.idx)));
  const state=()=>page.locator('#solver3d').getAttribute('data-state');
  const setSpeed=async(sec,prefix='entry')=>{
   const current=Number((await page.textContent('#'+prefix+'SpeedLabel')).match(/(\d+(?:\.\d+)?) s/)[1]);
   const delta=sec>current?0.5:-0.5;
   for(let n=0;n<Math.round(Math.abs(sec-current)/0.5);n++)
    await page.locator('#'+prefix+'Timing .timing-step[data-speed-step="'+delta+'"]').tap();
  };
  const record=async()=>page.evaluate(()=>{
   window.__changes=[];
   window.__start=performance.now();
   if(window.__obs)window.__obs.disconnect();
   window.__obs=new MutationObserver(records=>{
    for(const r of records){
     if(r.type==='attributes'&&r.target.matches('#cubeNet .sticker-cell'))
      window.__changes.push({idx:Number(r.target.dataset.idx),color:r.target.dataset.color,t:performance.now()});
    }
   });
   window.__obs.observe(document.querySelector('#cubeNet'),{subtree:true,attributes:true,attributeFilter:['data-color']});
  });
  const changes=()=>page.evaluate(()=>window.__changes);
  const expectStopped=async(why)=>{
   ok((await active()).length===0,label+': '+why+' removes cycling outline');
   ok(await page.locator('#faceGuide .auto-cycling').count()===0,label+': '+why+' removes close-up outline');
   const before=await state();
   await page.waitForTimeout(650);
   ok(await state()===before,label+': '+why+' stops color changes');
  };

  ok(await page.locator('[data-entry-mode="auto"]').getAttribute('aria-pressed')==='true',label+': auto is default');
  ok(await page.textContent('#entrySpeedLabel')==='Color speed: 2.0 s',label+': default speed is 2 seconds');
  ok(await page.locator('#entrySpeed').getAttribute('min')==='0.5'&&await page.locator('#entrySpeed').getAttribute('max')==='4'&&await page.locator('#entrySpeed').getAttribute('step')==='0.5',label+': speed range');
  const small=await page.evaluate(()=>[...document.querySelectorAll('.entry-mode-btn,#entryTiming .timing-step,#entrySpeed')].filter(el=>{
   const r=el.getBoundingClientRect();return r.width<44||r.height<44;
  }).map(el=>el.outerHTML.slice(0,100)));
  ok(small.length===0,label+': controls are large touch targets '+small.join(' '));
  await checkLayoutHealth(page,label+':entry');

  // Default timing, measured in real time on phone and iPad.
  if(vi===0||vi===3){
   await cell(0).tap();
   ok(await color(0)==='W',label+': starting automatic cycling keeps the current color');
   const pulse=await cell(0).evaluate(el=>({outline:getComputedStyle(el).outlineStyle,shadow:getComputedStyle(el).boxShadow}));
   ok(pulse.outline!=='none'&&pulse.shadow!=='none',label+': cycling sticker has a visible outline');
   await page.emulateMedia({reducedMotion:'no-preference'});
   ok(await cell(0).evaluate(el=>getComputedStyle(el).animationName)==='auto-cycle-pulse',label+': cycling outline pulses');
   await page.emulateMedia({reducedMotion:'reduce'});
   await page.waitForTimeout(1200);
   ok(await color(0)==='W',label+': default does not change before 2 seconds');
   await page.waitForFunction(()=>document.querySelector('#cubeNet .sticker-cell[data-idx="0"]').dataset.color!=='W',null,{timeout:2500});
   ok(await color(0)==='Y',label+': default advances one color after 2 seconds');
   await cell(0).tap();
   ok(await color(0)==='Y',label+': second tap keeps the current color');
   ok((await active()).length===0,label+': second tap removes outline');
   await page.waitForTimeout(2100);
   ok(await color(0)==='Y',label+': stopped sticker stays on its color');
  }

  // Changing speed changes the measured interval.
  await page.click('#btnResetInput');
  await setSpeed(0.5);
  ok(await page.textContent('#entrySpeedLabel')==='Color speed: 0.5 s',label+': stepper reaches 0.5 s');
  ok(await page.locator('#entryTiming [data-speed-step="-0.5"]').isDisabled(),label+': fastest limit is disabled');
  await record();
  await cell(0).tap();
  await page.waitForFunction(()=>window.__changes.length>=3,null,{timeout:4000});
  let ch=await changes();
  ok(ch.slice(0,3).map(c=>c.color).join('')==='YGB',label+': automatic cycling advances through colors');
  let gaps=ch.slice(1).map((c,i)=>c.t-ch[i].t);
  ok(gaps.every(g=>g>=350&&g<1100),label+': 0.5 s intervals: '+gaps.join(','));

  // Change speed while cycling.
  await setSpeed(1);
  await record();
  await page.waitForFunction(()=>window.__changes.length>=2,null,{timeout:4000});
  ch=await changes();
  gaps=ch.slice(1).map((c,i)=>c.t-ch[i].t);
  ok(gaps.every(g=>g>=800&&g<1700),label+': 1 s intervals: '+gaps.join(','));

  await setSpeed(0.5);
  await cell(1).tap();
  ok((await active()).join(',')==='1',label+': tapping another sticker switches cycling');
  const first=await color(0);
  await cell(1).tap();
  await expectStopped('stopping');
  ok(await color(0)===first,label+': previous sticker stopped');

  if(N===3){
   await cell(0).tap();
   await cell(4).dispatchEvent('click');
   ok(await cell(4).isDisabled()&&await color(4)==='W',label+': center remains locked');
   ok((await active()).join(',')==='0',label+': center does not start cycling');
   await cell(0).tap();
   await cell(4).dispatchEvent('click');
   ok((await active()).length===0,label+': locked center never activates');
  }

  // The larger close-up stickers work the same way.
  await page.locator('.face-guide-tab[data-face="R"]').tap();
  const close=page.locator('#faceGuide .guide-sticker[data-guide-idx="'+(N*N)+'"]');
  await close.tap();
  ok((await active()).join(',')===String(N*N)&&await page.locator('#faceGuide .auto-cycling').count()===1,label+': close-up starts cycling');
  await close.tap();
  ok((await active()).length===0,label+': close-up stops cycling');

  // Blank sticker starts with the face color.
  await page.click('#btnClearInput');
  await cell(2*N*N).tap();
  ok(await color(2*N*N)==='G',label+': blank sticker starts with its face color');
  await page.click('#btnClearInput');
  await expectStopped('clearing');

  await page.click('#btnResetInput');
  await cell(0).tap();
  await page.click('#tab-learn');
  await expectStopped('leaving the solver tab');
  await page.click('#tab-solver');
  await expectStopped('returning to the solver tab');

  for(const [button,why] of [['#btnResetInput','resetting'],['#btnScrambleInput','scrambling'],['#btnSolve','solving']]){
   await page.click('#btnResetInput');
   await cell(0).tap();
   await page.click(button);
   await expectStopped(why);
  }
  // Solving must stop cycling even when the entered cube is valid.
  await page.click('#btnScrambleInput');
  await cell(0).tap();
  await page.locator('#btnSolve').dispatchEvent('click');
  ok((await active()).length===0,label+': solving stops cycling immediately');
  await page.waitForSelector('#solutionCard:not(.hidden)');
  await expectStopped('solving a valid cube');

  await page.click('#btnResetInput');
  await cell(0).tap();
  await page.evaluate(()=>{
   Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});
   document.dispatchEvent(new Event('visibilitychange'));
   delete document.hidden;
  });
  await expectStopped('hiding the browser tab');

  await cell(0).tap();
  await page.click('.size-btn[data-size="'+(N===3?2:3)+'"]');
  await expectStopped('changing cube size');
  await page.click('.size-btn[data-size="'+N+'"]');

  await page.click('#btnResetInput');
  await cell(0).tap();
  await page.click('[data-entry-mode="cycle"]');
  await expectStopped('switching to manual mode');
  const before=await color(0);
  await cell(0).tap();
  ok(await color(0)!==before&&(await active()).length===0,label+': manual tap advances once');
  const manual=await color(0);
  await page.waitForTimeout(650);
  ok(await color(0)===manual,label+': manual mode does not cycle automatically');
  await page.click('[data-entry-mode="auto"]');

  // Slider changes and persistence.
  await page.locator('#entrySpeed').fill('1'); // slider position 1 => 3.5 s
  ok(await page.textContent('#entrySpeedLabel')==='Color speed: 3.5 s',label+': slider sets 3.5 s');
  await setSpeed(4);
  ok(await page.locator('#entryTiming [data-speed-step="0.5"]').isDisabled(),label+': slowest limit is disabled');
  await page.reload({waitUntil:'networkidle'});
  await page.waitForSelector('#cubeNet .sticker-cell');
  ok(await page.textContent('#entrySpeedLabel')==='Color speed: 4.0 s',label+': speed persists after reload');
  await page.click('.size-btn[data-size="'+N+'"]');

  // Solution playback uses the same setting.
  await page.click('#btnScrambleInput');
  await page.click('#methodOptimal');
  await page.click('#btnSolve');
  await page.waitForSelector('#solutionCard:not(.hidden)');
  ok(await page.textContent('#playSpeedLabel')==='Play speed: 4.0 s',label+': solution player shows saved speed');
  ok(await page.locator('#solutionCard .speed-btn').count()===0,label+': old speed presets replaced');
  await checkLayoutHealth(page,label+':player');
  const playerSmall=await page.evaluate(()=>[...document.querySelectorAll('#playTiming .timing-step,#playSpeed')].some(el=>{
   const r=el.getBoundingClientRect();return r.width<44||r.height<44;
  }));
  ok(!playerSmall,label+': player speed controls are large');

  const measurePlayback=async()=>{
   await page.click('#solRestart');
   await page.evaluate(()=>{
    window.__steps=[];
    const el=document.querySelector('#currentMoveStep');
    window.__stepObs=new MutationObserver(()=>{
     const m=el.textContent.match(/^Step (\d+)/);
     if(m)window.__steps.push({step:Number(m[1]),t:performance.now()});
    });
    window.__stepObs.observe(el,{childList:true,characterData:true,subtree:true});
   });
   await page.click('#solPlay');
   await page.waitForFunction(()=>window.__steps.length>=3,null,{timeout:10000});
   await page.click('#solPlay');
   return page.evaluate(()=>{
    window.__stepObs.disconnect();
    return window.__steps.slice(1).map((s,i)=>s.t-window.__steps[i].t);
   });
  };
  if(vi===0||vi===3){
   await setSpeed(2,'play');
   const slow=await measurePlayback();
   ok(slow.every(g=>g>=1700&&g<2900),label+': playback at 2 s: '+slow.join(','));
  }
  await setSpeed(0.5,'play');
  ok(await page.textContent('#entrySpeedLabel')==='Color speed: 0.5 s',label+': player control updates entry control');
  const fast=await measurePlayback();
  ok(fast.every(g=>g>=350&&g<1200),label+': playback at 0.5 s: '+fast.join(','));
  await page.reload({waitUntil:'networkidle'});
  ok(await page.textContent('#entrySpeedLabel')==='Color speed: 0.5 s',label+': player speed persists after reload');

  ok(errors.length===0,label+': '+errors.join(' | '));
  console.log('   Speed checks passed: '+vp.name);
  await ctx.close();
 }
 console.log('8. Automatic cycling, speed controls and playback passed on 4 viewports!');
}
