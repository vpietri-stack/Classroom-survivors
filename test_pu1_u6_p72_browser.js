'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm'),crypto=require('node:crypto'),{chromium}=require('playwright-core');
const d=require('./pu1_u6_p72_notes_data'),core=require('./api/src/functions/shared/previewNotesCore');
const {createServer}=require('./scripts/serve-pu1-u6-p72-73-local.cjs');
const assigned=core.atPage({book:'PU1',unit:'6',page:'72'});
a.equal(assigned.id,d.id);a.ok(assigned.startRegularStudy&&assigned.regularStudyAssignedOnly);
const ctx=vm.createContext({TEACHING_CONTENT:{},AVAILABLE_CONTENT:{},window:{}});
for(const f of ['content_pu1.js','non_spelling_content.js'])vm.runInContext(fs.readFileSync(f,'utf8'),ctx);
const content=ctx.TEACHING_CONTENT.PU1[6][72];
a.equal(content.vocab.length,15);
a.ok(['big','small','young'].every(w=>content.vocab.includes(w)));
a.equal(d.pages[3].height,1018);
a.ok(!d.pages[3].hotspots.some(h=>['p72-word-big','p72-word-small','p72-word-young'].includes(h.clip)));
const provenance=JSON.parse(fs.readFileSync('pu1_u6_p72_assets/audio-provenance.json','utf8'));
for(const [id,clip] of Object.entries(d.clips))a.equal(crypto.createHash('sha256').update(fs.readFileSync(clip.audio)).digest('hex'),provenance[id].sha256);
const server=createServer(),qa=path.join(os.tmpdir(),'pu1-u6-p72-qa');fs.mkdirSync(qa,{recursive:true});
(async()=>{
 await new Promise((r,j)=>{server.once('error',j);server.listen(0,'127.0.0.1',r)});const url='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--mute-audio']});
 try{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 await context.route('**/*',r=>r.request().url().startsWith(url+'/')&&!r.request().url().includes('/models/')?r.continue():r.abort());
 await context.addInitScript(()=>{window.__audio=[];const A=Audio;window.Audio=function(...args){const o=new A(...args);window.__audio.push(o);return o};window.Audio.prototype=A.prototype});
 const page=await context.newPage();page.setDefaultTimeout(18000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url+'/pu1-u6-p72-test',{waitUntil:'domcontentloaded'});
 const f=page.frameLocator('#preview-notes-overlay iframe');
 await f.locator('.hotspot').first().waitFor();
 a.equal(await f.locator('.note-page').count(),4);a.equal(await f.locator('.hotspot').count(),33);
 const ids=new Set();
 for(const [i,p] of d.pages.entries()){
   await f.locator('#page-'+(i+1)+' img').evaluate(img=>{img.loading='eager';return img.decode()});
   a.equal(await f.locator('#page-'+(i+1)+' img').evaluate(img=>img.naturalWidth),900);
   a.equal(await f.locator('#page-'+(i+1)+' img').evaluate(img=>img.naturalHeight),p.height);
   await f.locator('#page-'+(i+1)).screenshot({path:path.join(qa,'poster-'+(i+1)+'-phone.png')});
 }
 for(const h of await f.locator('.hotspot').all()){
   const id=await h.getAttribute('data-clip'),clip=d.clips[id];
   await h.evaluate(e=>e.scrollIntoView({block:'center'}));
   a.ok(await h.evaluate(n=>{const r=n.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===n}),id);
   await h.tap();a.equal(await f.locator('#nowPlaying').innerText(),clip.text,id);a.ok((await f.locator('#playerStatus').innerText()).includes(clip.translation),id);
   await page.waitForFunction(()=>document.querySelector('#preview-notes-overlay iframe').contentWindow.__audio.some(a=>!a.paused&&a.duration>.1&&a.currentTime>.02),{},{timeout:12000});
   // Close playback if present to prevent it obscuring lower targets.
   const close=f.locator('#closePlayer');if(await close.count())await close.click();
   else {const stop=f.locator('#stop');if(await stop.count())await stop.click();}
   ids.add(id);
 }
 a.equal(ids.size,33);console.log('PASS 4 mobile posters and all 33 English/CN audio hotspots');
 await page.setViewportSize({width:1100,height:900});
 const dialog=f.locator('#page-4');
 await dialog.screenshot({path:path.join(qa,'poster-4-desktop.png')});
 for(const h of await dialog.locator('.hotspot').all()) {await h.evaluate(e=>e.scrollIntoView({block:'center'}));a.ok(await h.evaluate(n=>{const r=n.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===n}));}
 console.log('PASS compact dialogue poster at desktop viewport; all six targets reachable');
 const samples=await page.evaluate(()=>Array.from({length:20},()=>PreviewNotes.prepareStudy('pu1-u6-p72')));
 for(const sample of samples){a.equal(sample.context.page,'72');a.equal(sample.words.length,5);a.equal(sample.exercises.length,5);a.ok(sample.words.every(w=>content.vocab.includes(w)));for(const e of sample.exercises){if(e.type==='sentence-scramble')a.ok(content.sentences.includes(e.sentence));else if(e.type==='sentence-match')a.ok(e.pairs.every(pair=>content.sentencePairs.some(p=>JSON.stringify(p)===JSON.stringify(pair))));else a.ok(content.nonSpellingExercises.some(x=>x.id===e.id&&x.type===e.type));}}
 await f.locator('#reader-study-start').tap();await page.waitForFunction(()=>STUDY_STATE.active&&STUDY_STATE.round==='A');
 const started=await page.evaluate(()=>({id:STUDY_STATE.previewNote.id,page:STUDY_STATE.previewNote.page,words:STUDY_STATE.words,boards:STUDY_STATE.nonSpellingExercises.length,placement:authActiveUser.page}));
 a.equal(started.id,d.id);a.equal(started.page,'72');a.equal(started.boards,5);a.ok(started.words.every(w=>content.vocab.includes(w)));a.equal(started.placement,'69');
 a.deepEqual(errors,[]);console.log('PASS independent p72 five-word/five-exercise Study launch, assignment unchanged');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
