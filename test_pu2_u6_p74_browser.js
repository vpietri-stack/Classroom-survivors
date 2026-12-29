'use strict';
const {openPendingPreview}=require('./scripts/quiet-preview-test.cjs');
const {chromium}=require('playwright-core'),a=require('node:assert/strict');
const d=require('./pu2_u6_p74_notes_data');
const {createServer}=require('./scripts/serve-pu2-u6-p74-local.cjs');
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
 // A future preview explicitly assigned to a student currently studying p72.
 const detached=await c.newPage();
 detached.on('pageerror',e=>errors.push(e.message));
 await detached.goto(home+'/pu2-u6-p74-test?page=72',{waitUntil:'domcontentloaded'});
 await openPendingPreview(detached,'pu2-u6-p74');
 const detachedFrame=detached.frameLocator('#preview-notes-overlay iframe');
 await detachedFrame.locator('.hotspot').first().waitFor({timeout:18000});
 const sampling=await detached.evaluate(()=>Array.from({length:25},()=>PreviewNotes.prepareStudy('pu2-u6-p74')).map(sample=>({page:sample.context.page,words:sample.words,exercises:sample.exercises,valid:sample.words.every(word=>TEACHING_CONTENT.PU2[6][74].vocab.includes(word)) && sample.exercises.every(e=>{const p=TEACHING_CONTENT.PU2[6][74]; if(e.type==='sentence-scramble')return p.sentences.includes(e.sentence);if(e.type==='sentence-match')return e.pairs.every(pair=>p.sentencePairs.some(x=>JSON.stringify(x)===JSON.stringify(pair)));return p.nonSpellingExercises.some(x=>x.id===e.id&&x.type===e.type);})})));
 for (const sample of sampling){a.equal(sample.page,'74');a.equal(sample.words.length,5);a.equal(sample.exercises.length,5);a.equal(sample.valid,true);}
 await detachedFrame.locator('#reader-study-start').click();
 await detached.waitForFunction(()=>STUDY_STATE.active&&STUDY_STATE.round==='A');
 const future=await detached.evaluate(()=>({id:STUDY_STATE.previewNote.id,page:authActiveUser.page,words:STUDY_STATE.words,valid:STUDY_STATE.words.every(word=>TEACHING_CONTENT.PU2[6][74].vocab.includes(word))}));
 a.equal(future.id,d.id);a.equal(future.page,'72');a.equal(future.words.length,5);a.equal(future.valid,true);
 // The actual Study renderer must load the six p74-specific images, even if the student is still on p72.
 for(const word of ['weather','weather report','weather map','warm','cool','ago']){
   const expected=await detached.evaluate(w=>AssetCache.contextualVocabImagePath(w,'PU2','6'),word);
   await detached.evaluate(w=>showVocabImage('roundA-image',w,'PU2'),word);
   await detached.waitForFunction(path=>{const el=document.querySelector('#roundA-image');return el.dataset.pendingVocab===path&&!el.classList.contains('hidden')&&el.naturalWidth>0;},expected);
   const dims=await detached.locator('#roundA-image').evaluate(el=>[el.naturalWidth,el.naturalHeight,el.getBoundingClientRect().width,el.getBoundingClientRect().height]);
   if(['weather','ago'].includes(word)){a.match(expected,/-square[.]webp$/);a.equal(dims[0],320);a.equal(dims[1],320);}
   else a.ok(Math.max(dims[0]/dims[1],dims[1]/dims[0])<1.8,word);
   a.ok(dims[2]>50&&Math.abs(dims[2]-dims[3])<1,word);
 }

 await detached.close();
 // Unit 8 student has a future preview assigned while Study remains on page 97.
 for(const [lesson,words] of [['pu1-u8-p98',['sofa','rug','floor']],['pu1-u8-p100',['hut','ranch','houseboat','treehouse','live in','at night','the same','different','village','flats']]]){
   const pupil=await c.newPage();pupil.on('pageerror',e=>errors.push(e.message));
   await pupil.goto(home+'/'+lesson+'-test?page=97',{waitUntil:'domcontentloaded'});
   await openPendingPreview(pupil,lesson);
   const pf=pupil.frameLocator('#preview-notes-overlay iframe');
   await pf.locator('.hotspot').first().waitFor({timeout:18000});
   await pf.locator('#reader-study-start').click();
   await pupil.waitForFunction(()=>STUDY_STATE.active&&STUDY_STATE.round==='A'&&!!document.querySelector('#roundA-image'));
   a.equal(await pupil.evaluate(()=>STUDY_STATE.previewNote.id),lesson);
   for(const viewport of [{width:390,height:805},{width:1250,height:900}]){
     await pupil.setViewportSize(viewport);
     for(const word of words){
       const expected=await pupil.evaluate(w=>AssetCache.contextualVocabImagePath(w,'PU1','8'),word);
       a.match(expected,/\?v=20261229-square$/);
       await pupil.evaluate(w=>showVocabImage('roundA-image',w),word);
       await pupil.waitForFunction(path=>{const el=document.querySelector('#roundA-image');return el.dataset.pendingVocab===path&&!el.classList.contains('hidden')&&el.naturalWidth===320&&el.naturalHeight===320;},expected);
       const dims=await pupil.locator('#roundA-image').evaluate(el=>[el.getBoundingClientRect().width,el.getBoundingClientRect().height]);
       a.ok(Math.abs(dims[0]-dims[1])<1 && dims[0]>80,word);
     }
   }
   await pupil.close();
 }
 emb.on('pageerror',e=>errors.push(e.message));
 await emb.goto(home+'/pu2-u6-p74-test?page=74',{waitUntil:'domcontentloaded'});
 await openPendingPreview(emb,'pu2-u6-p74');
 const frame=emb.frameLocator('#preview-notes-overlay iframe');
 await frame.locator('.hotspot').first().waitFor({timeout:18000});
 a.equal(await frame.locator('.note-page').count(),6);
 a.equal(await emb.evaluate(()=>[selectedClassContent.book,selectedClassContent.unit,selectedClassContent.page].join(':')),'PU2:6:74');
 await frame.locator('#reader-study-start').click();
 await emb.waitForFunction(()=>STUDY_STATE.active&&STUDY_STATE.round==='A');
 a.equal(await emb.evaluate(()=>[selectedClassContent.book,selectedClassContent.unit,selectedClassContent.page].join(':')),'PU2:6:74');
 await emb.close();
 const teacher=await c.newPage();
 await teacher.addInitScript(()=>{
   localStorage.setItem('savedUsers',JSON.stringify([{id:'p69-admin-fixture',name:'Test admin',role:'admin'}]));
   localStorage.setItem('activeUserId','p69-admin-fixture');
 });
 await teacher.goto(home+'/teacher_dashboard.html',{waitUntil:'domcontentloaded'});
 await teacher.evaluate(()=>populatePageSelect('settingsPage','PU2','6','74'));
 a.equal(await teacher.locator('#settingsPage').inputValue(),'74');
 a.equal(await teacher.locator('#settingsPage option[value="75"]').count(),0);
 a.match(await teacher.locator('#settingsPage option[value="74"]').textContent(),/74.*75/);
 await teacher.close();
 const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));
 await p.goto(home+'/pu2_u6_p74_notes.html');
 a.equal(await p.locator('.hotspot').count(),d.pages.reduce((n,p)=>n+p.hotspots.length,0));
 a.equal(await p.locator('#page-6 .weather-timeline-labels g').count(),4);
 a.deepEqual(await p.locator('#page-6 .weather-timeline-labels g text:first-of-type').allTextContents(),['Three days ago','Two days ago','Yesterday','Today']);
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
   if(process.argv.includes('--no-audio'))continue;
   await h.evaluate(n=>n.scrollIntoView({block:'center'}));await h.click();
   a.equal(await p.locator('#nowPlaying').innerText(),x.text,id);
   a.ok((await p.locator('#playerStatus').innerText()).includes(x.translation),id);
   await p.waitForFunction(n=>window.__qaAudio.slice(n).some(a=>a.currentTime>.045),before,{polling:35,timeout:7500});
 }
 if(process.argv.includes('--capture')){
  await p.locator('#page-6 .paper').screenshot({path:'.checks/pu2p74-timeline-mobile.png'});
 }
 await p.setViewportSize({width:1250,height:900});
 await p.locator('#page-1 img').scrollIntoViewIfNeeded();
 a.ok(await p.locator('#page-1 img').isVisible());
 for(const h of await p.locator('.hotspot').all()){
   await h.evaluate(n=>n.scrollIntoView({block:'center'}));
   a.ok(await h.evaluate(n=>{const r=n.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===n;}));
 }
 if(!process.argv.includes('--no-audio')){
 await p.locator('#zoom').selectOption('1.5');
 const zoomed=p.locator('#page-6 [data-clip="two-ago-q"]');
 await zoomed.click();
 a.equal(await p.locator('#nowPlaying').innerText(),'How was the weather two days ago?');
 await p.locator('#zoom').selectOption('1');
 await p.locator('#replay').click();
 await p.waitForFunction(()=>window.__qaAudio.at(-1)?.currentTime>.05);
 await p.locator('#speed').selectOption('0.8');a.equal(await p.evaluate(()=>window.__qaAudio.at(-1).playbackRate),.8);
 await p.locator('#stop').click();a.ok(await p.locator('#stop').isDisabled());
 }
 a.deepEqual(errors,[]);
 console.log('P74 opens from the assigned page and starts Study; audio and Chinese hints passed.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
