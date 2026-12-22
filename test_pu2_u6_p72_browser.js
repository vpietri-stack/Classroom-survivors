'use strict';
const {openPendingPreview}=require('./scripts/quiet-preview-test.cjs');
const {chromium}=require('playwright-core'),a=require('node:assert/strict');
const d=require('./pu2_u6_p72_notes_data');
const {createServer}=require('./scripts/serve-pu2-u6-local.cjs');
const server=createServer();
(async()=>{
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 const home='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({headless:true,channel:'msedge',args:['--mute-audio']});
 try {
 const c=await b.newContext({viewport:{width:390,height:805}});
 await c.route('**/*',r=>r.request().url().startsWith(home+'/')&&!r.request().url().includes('/models/')?r.continue():r.abort());
 await c.addInitScript(()=>{window.__qaAudio=[];const A=window.Audio;window.Audio=function(...x){const z=new A(...x);window.__qaAudio.push(z);return z;};window.Audio.prototype=A.prototype;});
 c.setDefaultTimeout(9500);
 const emb=await c.newPage(),errors=[];
 emb.on('pageerror',e=>errors.push(e.message));
 await emb.goto(home+'/pu2-u6-test?page=72',{waitUntil:'domcontentloaded'});
 await openPendingPreview(emb);
 const frame=emb.frameLocator('#preview-notes-overlay iframe');
 await frame.locator('.hotspot').first().waitFor({timeout:18000});
 a.equal(await frame.locator('.note-page').count(),6);
 a.equal(await emb.evaluate(()=>[selectedClassContent.book,selectedClassContent.unit,selectedClassContent.page].join(':')),'PU2:6:72');
 await frame.locator('#reader-study-start').click();
 await emb.waitForFunction(()=>STUDY_STATE.active&&STUDY_STATE.round==='A');
 await emb.close();
 const teacher=await c.newPage();
 await teacher.addInitScript(()=>{
   localStorage.setItem('savedUsers',JSON.stringify([{id:'p69-admin-fixture',name:'Test admin',role:'admin'}]));
   localStorage.setItem('activeUserId','p69-admin-fixture');
 });
 await teacher.goto(home+'/teacher_dashboard.html',{waitUntil:'domcontentloaded'});
 await teacher.evaluate(()=>populatePageSelect('settingsPage','PU2','6','72'));
 a.equal(await teacher.locator('#settingsPage').inputValue(),'72');
 a.equal(await teacher.locator('#settingsPage option[value="73"]').count(),0);
 a.match(await teacher.locator('#settingsPage option[value="72"]').textContent(),/72.*73/);
 await teacher.close();
 const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));
 await p.goto(home+'/pu2_u6_p72_notes.html');
 a.equal(await p.locator('.hotspot').count(),d.pages.reduce((n,p)=>n+p.hotspots.length,0));
 for(const [i,s] of d.pages.entries()){
   const im=p.locator('#page-'+(i+1)+' img');await im.scrollIntoViewIfNeeded();
   await p.waitForFunction(([i,w,h])=>{const im=document.querySelector('#page-'+i+' img');return im?.naturalWidth===w&&im?.naturalHeight===h;},[i+1,s.width,s.height]);
 }
 for(const [idx,h] of (await p.locator('.hotspot').all()).entries()){
   if(process.argv.includes('--smoke')&&idx>0&&idx!==42&&idx!==65)continue;
   const id=await h.getAttribute('data-clip'),x=d.clips[id];
   await h.evaluate(n=>n.scrollIntoView({block:'center'}));
   a.ok(await h.evaluate(n=>{const b=n.getBoundingClientRect(); return document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)===n;}),'hit geometry: '+id);
   const before=await p.evaluate(()=>window.__qaAudio.length);
   await h.evaluate(n=>n.scrollIntoView({block:'center'}));await h.click();
   a.equal(await p.locator('#nowPlaying').innerText(),x.text,id);
   a.ok((await p.locator('#playerStatus').innerText()).includes(x.translation),id);
   await p.waitForFunction(n=>window.__qaAudio.slice(n).some(a=>a.currentTime>.045),before,{polling:35,timeout:7500});
 }
 if(process.argv.includes('--capture')){
  await p.locator('#page-4').screenshot({path:'.checks/pu2p72-mobile.png'});
 }
 await p.setViewportSize({width:1250,height:900});
 await p.locator('#page-1 img').scrollIntoViewIfNeeded();
 a.ok(await p.locator('#page-1 img').isVisible());
 for(const h of await p.locator('.hotspot').all()){
   await h.evaluate(n=>n.scrollIntoView({block:'center'}));
   a.ok(await h.evaluate(n=>{const r=n.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===n;}));
 }
 await p.locator('#zoom').selectOption('1.5');
 const zoomed=p.locator('#page-6 [data-clip="were-there-boots"]');
 await zoomed.click();
 a.equal(await p.locator('#nowPlaying').innerText(),'Were there any boots in the bedroom?');
 await p.locator('#zoom').selectOption('1');
 await p.locator('#replay').click();
 await p.waitForFunction(()=>window.__qaAudio.at(-1)?.currentTime>.05);
 await p.locator('#speed').selectOption('0.8');a.equal(await p.evaluate(()=>window.__qaAudio.at(-1).playbackRate),.8);
 await p.locator('#stop').click();a.ok(await p.locator('#stop').isDisabled());
 a.deepEqual(errors,[]);
 console.log('P72 opens from the assigned page and starts Study; audio and Chinese hints passed.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
