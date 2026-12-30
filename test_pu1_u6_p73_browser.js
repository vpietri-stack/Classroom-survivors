'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm'),crypto=require('node:crypto'),{chromium}=require('playwright-core');
const d=require('./pu1_u6_p73_notes_data'),core=require('./api/src/functions/shared/previewNotesCore');
const {createServer}=require('./scripts/serve-pu1-u6-p72-73-local.cjs');
const assigned=core.atPage({book:'PU1',unit:'6',page:'73'});
a.equal(assigned.id,d.id);a.ok(assigned.startRegularStudy&&assigned.regularStudyAssignedOnly);
const ctx=vm.createContext({TEACHING_CONTENT:{},AVAILABLE_CONTENT:{},window:{}});
for(const f of ['content_pu1.js','non_spelling_content.js'])vm.runInContext(fs.readFileSync(f,'utf8'),ctx);
const content=ctx.TEACHING_CONTENT.PU1[6][73];
a.deepEqual(JSON.parse(JSON.stringify(content.vocab)),["let's","let's draw","let's read","let's play","let's colour","good idea"]);
a.ok(ctx.AVAILABLE_CONTENT.PU1[6].includes(73));
const zoo=ctx.TEACHING_CONTENT.PU1[6][72];
a.deepEqual([zoo.vocab.length,zoo.sentences.length,zoo.sentencePairs.length,zoo.nonSpellingExercises.filter(x=>x.type==='missing-word').length,zoo.nonSpellingExercises.filter(x=>x.type==='find-fix').length],[15,5,3,4,9]);
a.deepEqual([content.vocab.length,content.sentences.length,content.sentencePairs.length,content.nonSpellingExercises.filter(x=>x.type==='missing-word').length,content.nonSpellingExercises.filter(x=>x.type==='find-fix').length],[6,5,4,3,6]);
const movedTyped=['M23','M24','F31','F32','F33','F34'];
for(const id of movedTyped){
 const item=content.nonSpellingExercises.find(x=>x.id===id);
 a.ok(item,id);a.equal(item.srPage,'78',id);a.ok(!zoo.nonSpellingExercises.some(x=>x.id===id),id);
}
a.deepEqual(JSON.parse(JSON.stringify(content.sentences)),["Let's play a game.","Let's colour the elephants grey.","Let's look at the zebras.","That's a good idea.","OK."]);
a.deepEqual(JSON.parse(JSON.stringify(content.sentencePairs.slice(0,2))),[{a:"Let's play a game.",b:"OK, let's play on the computer"},{a:"Let's look at the zebras.",b:"Good idea, they're my favourite animals."}]);
for(const w of content.vocab) a.ok(fs.existsSync('images/vocab/'+w.replace(/ /g,'-')+'.png'),w);

const provenance=JSON.parse(fs.readFileSync('pu1_u6_p73_assets/audio-provenance.json','utf8'));
for(const [id,clip] of Object.entries(d.clips))a.equal(crypto.createHash('sha256').update(fs.readFileSync(clip.audio)).digest('hex'),provenance[id].sha256);
const server=createServer(),qa=path.join(os.tmpdir(),'pu1-u6-p73-qa');fs.mkdirSync(qa,{recursive:true});
(async()=>{
 await new Promise((r,j)=>{server.once('error',j);server.listen(0,'127.0.0.1',r)});const url='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--mute-audio']});
 try{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 await context.route('**/*',r=>r.request().url().startsWith(url+'/')&&!r.request().url().includes('/models/')?r.continue():r.abort());
 await context.addInitScript(()=>{window.__audio=[];const A=Audio;window.Audio=function(...args){const o=new A(...args);window.__audio.push(o);return o};window.Audio.prototype=A.prototype});
 const page=await context.newPage();page.setDefaultTimeout(18000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url+'/pu1-u6-p73-test',{waitUntil:'domcontentloaded'});
 const f=page.frameLocator('#preview-notes-overlay iframe');
 await f.locator('.hotspot').first().waitFor();
 a.equal(await f.locator('.note-page').count(),3);a.equal(await f.locator('.hotspot').count(),23);
 const ids=new Set();
 for(const [i,p] of d.pages.entries()){
   await f.locator('#page-'+(i+1)+' img').evaluate(img=>{img.loading='eager';return img.decode()});
   a.equal(await f.locator('#page-'+(i+1)+' img').evaluate(img=>img.naturalWidth),900);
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
 a.equal(ids.size,20);console.log('PASS 3 mobile posters and all 20 English/CN audio hotspots');
 const resources=await page.evaluate(()=>TEACHING_CONTENT.PU1[6][73].vocab.map(w=>({w,cn:getLocalTranslation(w,'PU1','vocab'),audio:AssetCache.audioPath(w,'PU1','6'),img:AssetCache.vocabImagePath(w)})));
 for(const {w,cn,audio,img} of resources){a.ok(cn,w);a.ok(audio.startsWith('pu1_u6_p73_assets/audio/p73-vocab-'),w);a.ok(fs.existsSync(audio),w);a.ok(fs.existsSync(img),w);}
 const samples=await page.evaluate(()=>Array.from({length:20},()=>PreviewNotes.prepareStudy('pu1-u6-p73')));
 for(const sample of samples){a.equal(sample.context.page,'73');a.equal(sample.words.length,5);a.equal(sample.exercises.length,5);a.ok(sample.words.every(w=>content.vocab.includes(w)));for(const e of sample.exercises){if(e.type==='sentence-scramble')a.ok(content.sentences.includes(e.sentence));else if(e.type==='sentence-match')a.ok(e.pairs.every(pair=>content.sentencePairs.some(p=>JSON.stringify(p)===JSON.stringify(pair))));else a.ok(content.nonSpellingExercises.some(x=>x.id===e.id&&x.type===e.type));}}
 await f.locator('#reader-study-start').tap();await page.waitForFunction(()=>STUDY_STATE.active&&STUDY_STATE.round==='A');
 const started=await page.evaluate(()=>({id:STUDY_STATE.previewNote.id,page:STUDY_STATE.previewNote.page,words:STUDY_STATE.words,boards:STUDY_STATE.nonSpellingExercises.length,placement:authActiveUser.page}));
 a.equal(started.id,d.id);a.equal(started.page,'73');a.equal(started.boards,5);a.ok(started.words.every(w=>content.vocab.includes(w)));a.equal(started.placement,'69');
 a.deepEqual(errors,[]);console.log('PASS independent p73 five-word/five-exercise Study launch, assignment unchanged');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
