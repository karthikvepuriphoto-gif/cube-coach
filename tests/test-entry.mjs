
import assert from 'node:assert/strict';

const FACES=['U','R','F','D','L','B'];
const COLORS={U:'W',R:'R',F:'G',D:'Y',L:'O',B:'B'};
const ORDER=['W','Y','G','B','R','O'];
const NORMAL={U:[0,1,0],R:[1,0,0],F:[0,0,1],D:[0,-1,0],L:[-1,0,0],B:[0,0,-1]};

// These views describe how a person holds the cube, independently of the app.
const VIEWS={
 F:{n:[0,0,1],right:[1,0,0],up:[0,1,0]},
 R:{n:[1,0,0],right:[0,0,-1],up:[0,1,0]},
 B:{n:[0,0,-1],right:[-1,0,0],up:[0,1,0]},
 L:{n:[-1,0,0],right:[0,0,1],up:[0,1,0]},
 U:{n:[0,1,0],right:[1,0,0],up:[0,0,-1]},
 D:{n:[0,-1,0],right:[1,0,0],up:[0,0,1]},
};
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const key=(p,n)=>p.join(',')+'|'+n.join(',');

function position(f,r,c,N){
 const v=VIEWS[f], m=N-1;
 const a=2*c-m, b=m-2*r;
 const p=[0,1,2].map(i=>v.n[i]*m+v.right[i]*a+v.up[i]*b);
 return {p,n:v.n};
}

class PhysicalCube{
 constructor(N){
   this.N=N; this.map=new Map();
   for(const f of FACES)for(let r=0;r<N;r++)for(let c=0;c<N;c++){
     const {p,n}=position(f,r,c,N);
     this.map.set(key(p,n),COLORS[f]);
   }
 }
 view(f){
   return Array.from({length:this.N},(_,r)=>Array.from({length:this.N},(_,c)=>{
     const {p,n}=position(f,r,c,this.N);
     return this.map.get(key(p,n));
   }));
 }
 turn(move){
   const next=new Map(), m=this.N-1;
   if(move==='Flip'){
     const flip=v=>[-v[0],-v[1],v[2]];
     for(const [k,color] of this.map){
       const [p,n]=k.split('|').map(x=>x.split(',').map(Number));
       next.set(key(flip(p),flip(n)),color);
     }
   }else{
     const axis=NORMAL[move[0]];
     const times=move.endsWith('2')?2:move.endsWith("'")?3:1;
     const rotate=v=>{
       const d=dot(v,axis), c=cross(axis,v);
       return v.map((x,i)=>axis[i]*d-c[i]);
     };
     for(const [k,color] of this.map){
       let [p,n]=k.split('|').map(x=>x.split(',').map(Number));
       if(dot(p,axis)===m)for(let t=0;t<times;t++){p=rotate(p);n=rotate(n);}
       next.set(key(p,n),color);
     }
   }
   this.map=next;
   return this;
 }
 solved(){return FACES.every(f=>new Set(this.view(f).flat()).size===1);}
 string(){return FACES.map(f=>this.view(f).flat().join('')).join('');}
}


function seededRng(seed){
 return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
}
function physicalScramble(N,rng){
 const c=new PhysicalCube(N);
 let last='';
 for(let i=0;i<(N===2?12:25);i++){
   let f;
   do{f=FACES[Math.floor(rng()*6)];}while(f===last);
   last=f;
   c.turn(f+['',"'",'2'][Math.floor(rng()*3)]);
 }
 return c;
}


// Wait until the 3D cube has finished every queued move animation.
async function waitForCubeIdle(page, sel){
  await page.waitForTimeout(30);
  await page.waitForFunction(sel=>{const el=document.querySelector(sel);return el && el.dataset.animating!=='1';}, sel, {timeout:10000});
}


// Enter a physical cube by tapping the net, using what each face looks like
// when the cube is held exactly as the face guide says.
async function enterPhysicalViews(page,cube,N,label){
  await page.click('#btnClearInput');
  await page.locator('#cubeNet').scrollIntoViewIfNeeded();
  const positions=await page.evaluate(()=>{
    const out={};
    for(const face of document.querySelectorAll('#cubeNet .net-face')){
      const cells=[...face.querySelectorAll('.sticker-cell')].map(el=>{const r=el.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,el};});
      const rows=[...cells].sort((a,b)=>a.y-b.y);
      const n=Math.sqrt(rows.length), sorted=[];
      for(let r=0;r<n;r++)sorted.push(...rows.slice(r*n,(r+1)*n).sort((a,b)=>a.x-b.x));
      out[face.dataset.face]=sorted.map(c=>c.el.dataset.idx);
    }
    return out;
  });
  for(const f of FACES){
    const view=cube.view(f).flat();
    await page.evaluate(f=>{
      const el=document.querySelector('#cubeNet .net-face[data-face="'+f+'"]');
      const r=el.getBoundingClientRect();
      const header=document.querySelector('.topbar').getBoundingClientRect().bottom;
      if(r.top<header+4 || r.bottom>window.innerHeight-4) window.scrollBy(0,r.top-header-12);
    },f);
    const pts=await page.evaluate(({f,ids})=>ids.map(id=>{const r=document.querySelector('#cubeNet .sticker-cell[data-idx="'+id+'"]').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};}),{f,ids:positions[f]});
    for(let j=0;j<view.length;j++){
      if(N===3&&j===4)continue;
      const idx=positions[f][j];
      const read=()=>page.evaluate(idx=>document.querySelector('#cubeNet .sticker-cell[data-idx="'+idx+'"]').dataset.color,idx);
      let current=await read(), tries=0;
      while(current!==view[j]&&tries<8){await page.touchscreen.tap(pts[j].x,pts[j].y);current=await read();tries++;}
      if(current!==view[j])throw new Error(label+' could not cycle sticker '+idx+' to '+view[j]);
    }
  }
  return page.locator('#solver3d').getAttribute('data-state');
}

async function setSize(page,N){
 await page.click('.size-btn[data-size="'+N+'"]');
}
async function colorAt(page,idx){
 return page.locator('#cubeNet .sticker-cell[data-idx="'+idx+'"]').getAttribute('data-color');
}
async function assertSynced(page,ok,label,idx){
 const data=await page.evaluate(idx=>{
   const cells=[...document.querySelectorAll('#cubeNet .sticker-cell')];
   const colors=cells.map(c=>c.dataset.color||'-');
   const counts={};
   document.querySelectorAll('#colorPalette [data-color]').forEach(e=>counts[e.dataset.color]=e.querySelector('.swatch-count').textContent);
   return {colors:colors.join(''),preview:document.querySelector('#solver3d').dataset.state,counts,
     background:cells[idx].style.background, guide:document.querySelector('#faceGuide .guide-sticker[data-guide-idx="'+idx+'"]')?.style.background};
 },idx);
 ok(data.preview===data.colors.replace(/-/g,'' ) || data.preview===data.colors,label+': 3D preview must match net');
 const N=Math.sqrt(data.colors.length/6);
 for(const c of ORDER){
   const count=[...data.preview].filter(x=>x===c).length;
   ok(data.counts[c]===count+'/'+(N*N),label+': count for '+c+' expected '+count+' got '+data.counts[c]);
 }
 if(data.guide)ok(data.guide===data.background,label+': close-up face must match net');
}

export async function runEntryChecks({browser,targetUrl,ok,checkLayoutHealth,shotsDir}){
 const viewports=[
  {name:'iphone-portrait',width:390,height:844,isMobile:true},
  {name:'iphone-landscape',width:844,height:390,isMobile:true},
  {name:'ipad-portrait',width:820,height:1180,isMobile:false},
  {name:'ipad-landscape',width:1180,height:820,isMobile:false},
 ];
 const rng=seededRng(20261228);
 const totals={2:0,3:0};

 for(let vi=0;vi<viewports.length;vi++){
  const vp=viewports[vi];
  const ctx=await browser.newContext({viewport:{width:vp.width,height:vp.height},hasTouch:true,isMobile:vp.isMobile});
  const page=await ctx.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto(targetUrl,{waitUntil:'networkidle'});
  await page.waitForSelector('#cubeNet .sticker-cell');

  for(const N of [3,2]){
   const label=vp.name+' '+N+'x'+N;
   await setSize(page,N);
   await page.click('#btnResetInput');
   ok(await page.locator('#colorPalette .swatch-btn').count()===0,label+': tap-to-cycle is default');
   if(N===2){
    // Start fresh: the previous size was deliberately switched to manual mode.
    await page.reload({waitUntil:"networkidle"});
    await page.waitForSelector("#cubeNet .sticker-cell");
    await setSize(page,N);
    await page.click("#btnResetInput");
   }
   ok(await page.locator('[data-entry-mode="auto"]').getAttribute('aria-pressed')==='true',label+': automatic color change is default');
   ok(/Tap a sticker to start changing its color/i.test(await page.textContent('#painterGuide')),label+': guide explains automatic tapping');
   await page.click('[data-entry-mode="cycle"]');
   ok(/Tap a sticker to change its color/i.test(await page.textContent('#painterGuide')),label+': guide explains manual tapping');

   const solved=[...('W'.repeat(N*N)+'R'.repeat(N*N)+'G'.repeat(N*N)+'Y'.repeat(N*N)+'O'.repeat(N*N)+'B'.repeat(N*N))].join('');
   ok(await page.locator('#solver3d').getAttribute('data-state')===solved,label+': 3D starts white top, green front, red right');
   ok(/White Top/.test(await page.textContent('#solverOrientTip')),label+': white top badge');
   ok(/White.*Top/is.test(await page.textContent('#painterGuide')),label+': white top instructions');

   if(N===3){
     const centers=await page.evaluate(()=>[...document.querySelectorAll('#cubeNet .net-face')].map(f=>{
       const c=f.querySelectorAll('.sticker-cell');
       const mid=c[4];
       return {face:f.dataset.face,color:mid.dataset.color,disabled:mid.disabled,label:f.querySelector('.net-face-label').textContent};
     }));
     ok(centers.length===6 && centers.every(c=>c.disabled&&c.color===COLORS[c.face]),label+': all centers locked to standard colors');
     const name={U:'White',R:'Red',F:'Green',D:'Yellow',L:'Orange',B:'Blue'};
     ok(centers.every(c=>c.label.includes(name[c.face])),label+': net labels show correct colors');
     const box=await page.locator('#cubeNet .sticker-cell[data-idx="4"]').boundingBox();
     await page.locator('#cubeNet .sticker-cell[data-idx="4"]').scrollIntoViewIfNeeded();
     const b2=await page.locator('#cubeNet .sticker-cell[data-idx="4"]').boundingBox();
     await page.touchscreen.tap(b2.x+b2.width/2,b2.y+b2.height/2);
     ok(await colorAt(page,4)==='W',label+': tapping center keeps white');
     assert.ok(box);
   }

   await page.click('#btnClearInput');
   // Blank sticker: each face starts with the color of that face.
   for(let fi=0;fi<6;fi++){
     const idx=fi*N*N;
     await page.locator('#cubeNet .sticker-cell[data-idx="'+idx+'"]').tap();
     ok(await colorAt(page,idx)===COLORS[FACES[fi]],label+': blank '+FACES[fi]+' starts on its face color');
   }
   await page.click('#btnClearInput');

   const cell=page.locator('#cubeNet .sticker-cell[data-idx="0"]');
   await cell.tap();
   ok(await colorAt(page,0)==='W',label+': first tap fills white');
   await cell.evaluate(el=>el.dataset.persisted='yes');
   await cell.scrollIntoViewIfNeeded();
   const box=await cell.boundingBox();
   // Rapid real touch taps at exactly the same coordinates.
   for(let i=1;i<=6;i++){
     await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
     const expected=ORDER[i%6];
     const actual=await colorAt(page,0);
     ok(actual===expected,label+': tap '+i+' expected '+expected+' got '+actual);
   }
   ok(await cell.getAttribute('data-persisted')==='yes',label+': sticker element survives repeated taps');
   const touch=await page.evaluate(()=>({
     action:getComputedStyle(document.querySelector('#cubeNet .sticker-cell')).touchAction,
     scale:window.visualViewport?window.visualViewport.scale:1,
     animations:document.querySelector('#cubeNet .sticker-cell').getAnimations().length,
   }));
   ok(touch.action==='manipulation',label+': touch-action manipulation');
   ok(touch.scale===1,label+': no double-tap zoom');
   ok(touch.animations>0,label+': tapping gives pop animation');
   await assertSynced(page,ok,label,0);

   // Complete all white stickers on the top face; cycling another sticker skips white.
   await page.click('#btnClearInput');
   // Fill white by tapping every white... use palette only to prepare this skipping case.
   await page.click('#btnPaletteToggle');
   ok(await page.locator('#colorPalette .swatch-btn').count()===6,label+': optional palette opens');
   await page.click('#colorPalette .swatch-btn[data-color="W"]');
   const whiteIdx=[];
   for(let i=0;i<N*N;i++)if(!(N===3&&i===4))whiteIdx.push(i);
   for(const i of whiteIdx)await page.locator('#cubeNet .sticker-cell[data-idx="'+i+'"]').tap();
   await assertSynced(page,ok,label+' palette',whiteIdx[0]);
   await page.click('#colorPalette .swatch-btn[data-color="O"]');
   const other=N*N*2; // front sticker
   await page.locator('#cubeNet .sticker-cell[data-idx="'+other+'"]').tap();
   ok(await colorAt(page,other)==='O',label+': palette paints selected color');
   await page.click('#btnPaletteToggle');
   await page.click('[data-entry-mode="cycle"]');
   await page.locator('#cubeNet .sticker-cell[data-idx="'+other+'"]').tap();
   ok(await colorAt(page,other)==='Y',label+': cycle skips filled white after orange');

   // Each face has a visible holding instruction.
   for(const f of FACES){
     await page.locator('.face-guide-tab[data-face="'+f+'"]').tap();
     const txt=await page.textContent('#faceGuideText');
     const expected={U:/White/,D:/Yellow.*|bottom/i,F:/Green/,R:/Red/,L:/Orange/,B:/Blue/}[f];
     ok(expected.test(txt)&&txt.length>30,label+': holding instructions for '+f);
     if(['R','B','L'].includes(f))ok(/White on top/.test(txt),label+': keep white on top for '+f);
     if(f==='B')ok(/turn the whole cube to the left twice \(or to the right twice\)/.test(txt),label+': back guide says turn twice: '+txt);
     if(f==='D')ok(/tilting the top away from you/.test(txt)&&/Green should be right above Yellow/.test(txt),label+': bottom guide says how to tilt: '+txt);
   }
   await checkLayoutHealth(page,label+':entry');

   // Round trips: independently simulate a physical cube and copy what each view shows.
   await page.emulateMedia({reducedMotion:'reduce'});
   const count=vi<2?13:12;
   for(let t=0;t<count;t++){
     const cube=physicalScramble(N,rng);
     await page.click('#btnClearInput');

     // Determine sticker order from the rendered geometry, not data-idx.
     await page.locator('#cubeNet').scrollIntoViewIfNeeded();
     const positions=await page.evaluate(()=>{
       const out={};
       for(const face of document.querySelectorAll('#cubeNet .net-face')){
         const cells=[...face.querySelectorAll('.sticker-cell')].map(el=>{
           const r=el.getBoundingClientRect();
           return {x:r.left+r.width/2+window.scrollX,y:r.top+r.height/2+window.scrollY,el};
         });
         const rows=[...cells].sort((a,b)=>a.y-b.y);
         const n=Math.sqrt(rows.length), sorted=[];
         for(let r=0;r<n;r++)sorted.push(...rows.slice(r*n,(r+1)*n).sort((a,b)=>a.x-b.x));
         out[face.dataset.face]=sorted.map(c=>c.el.dataset.idx);
       }
       return out;
     });

     // Use real touch events at fixed coordinates. Scroll between faces only when needed.
     for(const f of FACES){
       const view=cube.view(f).flat();
       await page.evaluate(f=>{
         const el=document.querySelector('#cubeNet .net-face[data-face="'+f+'"]');
         const r=el.getBoundingClientRect();
         const header=document.querySelector('.topbar').getBoundingClientRect().bottom;
         if(r.top<header+4 || r.bottom>window.innerHeight-4)
           window.scrollBy(0,r.top-header-12);
       },f);
       const facePoints=await page.evaluate(({f,ids})=>{
         return ids.map(id=>{
           const r=document.querySelector('#cubeNet .sticker-cell[data-idx="'+id+'"]').getBoundingClientRect();
           return {x:r.x+r.width/2,y:r.y+r.height/2};
         });
       },{f,ids:positions[f]});
       for(let j=0;j<view.length;j++){
         const desired=view[j];
         const idx=positions[f][j];
         if(N===3&&j===4)continue;
         const read=()=>page.evaluate(idx=>document.querySelector('#cubeNet .sticker-cell[data-idx="'+idx+'"]').dataset.color,idx);
         let current=await read();
         let tries=0;
         while(current!==desired&&tries<8){
           await page.touchscreen.tap(facePoints[j].x,facePoints[j].y);
           current=await read();
           tries++;
         }
         if(current!==desired)throw new Error(label+' could not cycle sticker '+idx+' to '+desired);
       }
     }
     const entered=await page.locator('#solver3d').getAttribute('data-state');
     ok(entered===cube.string(),label+' round trip '+t+': entered cube differs from physical views');

     const beginner=t===0;
     await page.click(beginner?'#methodBeginner':'#methodOptimal');
     await page.click('#btnSolve');
     await page.waitForFunction(()=>!document.querySelector('#solutionCard').classList.contains('hidden') || !document.querySelector('#solverError').classList.contains('hidden'),null,{timeout:15000});
     if(await page.locator('#solverError').isVisible()){
       throw new Error(label+' rejected correctly entered cube: '+await page.textContent('#solverError'));
     }
     const moves=await page.locator('#solutionMoveCards .move-chip-btn').allTextContents();
     const solved=new PhysicalCube(N);
     solved.map=new Map(cube.map);
     for(const m of moves)solved.turn(m.trim());
     ok(solved.solved(),label+' round trip '+t+': displayed solution does not solve physical cube: '+moves.join(' '));
     totals[N]++;

     if(beginner){
       const flipAt=moves.indexOf('Flip');
       if(flipAt>=0){
         // Jump to the state just before the flip, then animate the flip forward and back.
         if(flipAt>0)await page.locator('#solutionMoveCards .move-chip-btn').nth(flipAt-1).click();
         ok(await page.locator('#solverFlipNotice').isVisible(),label+': flip notice before flipping');
         await page.click('#solNext');
         await waitForCubeIdle(page, '#solver3d');
         let st=await page.locator('#solver3d').getAttribute('data-state');
         ok(st.slice(3*N*N,4*N*N)==='W'.repeat(N*N),label+': white bottom after solution flip');
         ok(await page.locator('#solverOrientTip').getAttribute('data-hold')==='yellow-top',label+': badge changes after flip');
         await page.click('#solBack');
         await waitForCubeIdle(page, '#solver3d');
         st=await page.locator('#solver3d').getAttribute('data-state');
         ok(st.slice(0,N*N)==='W'.repeat(N*N),label+': going back undoes flip');
         ok(await page.locator('#solverOrientTip').getAttribute('data-hold')==='white-top',label+': badge restored after undoing flip');
       }
     }
   }
   // Single legal moves on a solved cube, entered face by face as seen per the hold guide.
   let singleMoves=0;
   for(const mv of ['R','U','F','D','L','B']){
     const cube=new PhysicalCube(N).turn(mv);
     const entered=await enterPhysicalViews(page,cube,N,label+' '+mv);
     ok(entered===cube.string(),label+' solved+'+mv+': entered cube differs from physical views');
     await page.click(mv==='R'?'#methodBeginner':'#methodOptimal');
     await page.click('#btnSolve');
     await page.waitForFunction(()=>!document.querySelector('#solutionCard').classList.contains('hidden') || !document.querySelector('#solverError').classList.contains('hidden'),null,{timeout:15000});
     if(await page.locator('#solverError').isVisible()) throw new Error(label+' solved+'+mv+' rejected: '+await page.textContent('#solverError'));
     const moves=await page.locator('#solutionMoveCards .move-chip-btn').allTextContents();
     const phys=new PhysicalCube(N); phys.map=new Map(cube.map);
     for(const m of moves)phys.turn(m.trim());
     ok(phys.solved(),label+' solved+'+mv+': solution does not solve it: '+moves.join(' '));
     singleMoves++;
   }
   totals['single'+(N)]=(totals['single'+N]||0)+singleMoves;
   await page.click('#methodOptimal');

   await page.emulateMedia({reducedMotion:'no-preference'});
   await page.click('#methodOptimal');

   // Invalid cube entered through the UI should name a face to re-check.
   await page.click('#btnResetInput');
   await page.click('#btnPaletteToggle');
   const corner=N===3?[29,26,15]:[13,11,6]; // bottom front-right
   const base=new PhysicalCube(N).string();
   const cyc=[base[corner[1]],base[corner[2]],base[corner[0]]];
   for(let k=0;k<3;k++){
     await page.click('#colorPalette .swatch-btn[data-color="'+cyc[k]+'"]');
     await page.locator('#cubeNet .sticker-cell[data-idx="'+corner[k]+'"]').tap();
   }
   await page.click('#btnSolve');
   const err=await page.textContent('#solverError');
   ok(/twisted/i.test(err)&&/Most likely face to re-check/i.test(err),label+': helpful twisted-corner error: '+err);
   ok(await page.locator('#cubeNet .net-face.guide-suspect').count()===1,label+': suspected face highlighted');
   await checkLayoutHealth(page,label+':error');
   await page.click('#btnPaletteToggle');
   await page.click('[data-entry-mode="cycle"]');


   // Learn and practice default orientations.
   await page.click('#btnResetInput');
   await page.click('#tab-learn');
   await page.locator('#lessonStrip .lesson-pill-card').nth(0).click();
   {const ls=await page.locator('#learn3d').getAttribute('data-state'); const ci=Math.floor(N*N/2); ok(ls[ci]==='W' && ls[3*N*N+ci]==='Y' && ls[2*N*N+ci]==='G',label+': learn notation starts white on top, yellow bottom, green front: '+ls);}

   const first=page.locator('#lessonStrip .lesson-pill-card').nth(2);
   await first.click();
   let learn=await page.locator('#learn3d').getAttribute('data-state');
   if(N===2){
     // 2x2 lesson 3 begins with white on top and demonstrates the flip.
     ok(learn.slice(0,4)==='WWWW',label+': yellow-face lesson begins with completed white layer on top');
   }
   await page.click('#tab-practice');
   await page.click('#pracResetCube');
   ok(await page.locator('#practice3d').getAttribute('data-state')===solved,label+': practice starts white on top');
   await page.click('#tab-learn');

   const flipLesson=N===3?3:2;
   await page.locator('#lessonStrip .lesson-pill-card').nth(flipLesson).click();
   ok(/Flip it! White goes to the bottom/.test(await page.textContent('#learnOrientation')),label+': lesson explains flip');
   learn=await page.locator('#learn3d').getAttribute('data-state');
   ok(learn.slice(0,N*N)==='W'.repeat(N*N),label+': lesson before flip has white on top');
   await page.click('#demoStep');
   await page.waitForFunction(()=>!document.querySelector('#learnDemoStatus').textContent.startsWith('Tap Play'));
   await page.waitForTimeout(800);
   learn=await page.locator('#learn3d').getAttribute('data-state');
   ok(learn.slice(3*N*N,4*N*N)==='W'.repeat(N*N),label+': lesson demo flips white to bottom');
   await checkLayoutHealth(page,label+':flip lesson');
   if(N===3&&vp.name==='ipad-landscape')await page.screenshot({path:shotsDir+'/ipad-learn-flip.png'});
   await page.click('#tab-solver');
  }

  if(vi===3){
   await page.evaluate(async()=>{if(navigator.serviceWorker)await navigator.serviceWorker.ready;});
   const keys=await page.evaluate(()=>caches.keys());
   ok(keys.includes('cube-coach-v3')&&!keys.includes('cube-coach-v2')&&!keys.includes('cube-coach-v1'),'Service worker uses new cache: '+keys.join(','));
   const cached=await page.evaluate(async()=>{
     const c=await caches.open('cube-coach-v3');
     return (await Promise.all(['./js/orientation.js','./js/entry-guide.js','./js/diagnostics.js'].map(u=>c.match(u)))).every(Boolean);
   });
   ok(cached,'New modules are cached for offline use');
  }
  ok(errors.length===0,vp.name+' entry errors: '+errors.join(' | '));
  console.log('   Entry checks passed: '+vp.name);
  await ctx.close();
 }
 ok(totals[2]>=50&&totals[3]>=50,'At least 50 round trips per cube size');
 console.log('6. Physical-view UI round trips passed: '+totals[2]+' x 2x2, '+totals[3]+' x 3x3');
 console.log('7. Single-move (R, U, F, D, L, B) UI entries passed: '+(totals.single2||0)+' x 2x2, '+(totals.single3||0)+' x 3x3');
}
