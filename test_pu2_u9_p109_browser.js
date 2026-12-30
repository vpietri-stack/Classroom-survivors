'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {chromium}=require('playwright-core');
const d=require('./pu2_u9_p109_notes_data');
const core=require('./api/src/functions/shared/previewNotesCore');
const {createServer}=require('./scripts/serve-pu2-u9-p109-local.cjs');
const placement={book:'PU2',unit:'9',page:'109'};
const assigned=core.atPage(placement);
a.equal(assigned.id,d.id);
a.ok(assigned.listenOnly && assigned.regularStudyAssignedOnly && assigned.startRegularStudy && !assigned.libraryOnly);
a.equal(assigned.thumbs.length,2);
const context=vm.createContext({TEACHING_CONTENT:{},AVAILABLE_CONTENT:{},window:{}});
for(const file of ['content_pu2.js','non_spelling_content.js']) vm.runInContext(fs.readFileSync(file,'utf8'),context);
const content=context.TEACHING_CONTENT.PU2[9][109];
a.ok(context.AVAILABLE_CONTENT.PU2[9].includes(109));
a.deepEqual([content.vocab.length,content.sentences.length,content.sentencePairs.length,content.nonSpellingExercises.filter(x=>x.type==='missing-word').length,content.nonSpellingExercises.filter(x=>x.type==='find-fix').length],[17,6,10,8,10]);
const refs=new Set();
for(const p of d.pages) for(const h of p.hotspots) {
 const [x,y,w,t]=h.rect;
 a.ok(x>=0&&y>=0&&w>0&&t>0&&x+w<=p.width&&y+t<=p.height,h.clip);
 refs.add(h.clip);
 for(const other of p.hotspots){if(other===h)continue;const [ox,oy,ow,ot]=other.rect;a.ok(!(Math.min(x+w,ox+ow)>Math.max(x,ox)&&Math.min(y+t,oy+ot)>Math.max(y,oy)),h.clip+' '+other.clip);}
}
a.equal(refs.size,67);
a.equal(Object.values(d.clips).filter(c=>c.kind==='word').length,34);
for(const id of refs){a.ok(d.clips[id].translation); if(!process.argv.includes('--no-audio'))a.ok(fs.statSync(d.clips[id].audio).size>500,id);}
const server=createServer(),noAudio=process.argv.includes('--no-audio');
(async()=>{
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 const base='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({headless:true,channel:'msedge',args:['--mute-audio']});
 try{
  const c=await b.newContext({viewport:{width:390,height:805},isMobile:true,hasTouch:true});
  await c.route('**/*',r=>r.request().url().startsWith(base+'/')&&!r.request().url().includes('/models/')?r.continue():r.abort());
  await c.addInitScript(()=>{window.__audio=[];const A=Audio;window.Audio=function(...s){const o=new A(...s);window.__audio.push(o);return o};window.Audio.prototype=A.prototype;});
  const errors=[];
  const s=await c.newPage();s.on('pageerror',e=>errors.push(e.message));
  await s.goto(base+'/pu2-u9-p109-test',{waitUntil:'domcontentloaded'});
  await s.waitForFunction(()=>window.PreviewNotes&&typeof authActiveUser!=='undefined'&&authActiveUser?.page==='104',{},{timeout:18000});
  a.equal(await s.evaluate(()=>[selectedClassContent.book,selectedClassContent.unit,selectedClassContent.page].join(':')),'PU2:8:104');
  const samples=await s.evaluate(()=>Array.from({length:25},()=>PreviewNotes.prepareStudy('pu2-u9-p109')));
  for(const sample of samples){a.equal(sample.context.page,'109');a.equal(sample.words.length,5);a.equal(sample.exercises.length,5);a.ok(sample.words.every(w=>content.vocab.includes(w)));for(const e of sample.exercises){if(e.type==='sentence-scramble')a.ok(content.sentences.includes(e.sentence));else if(e.type==='sentence-match')a.ok(e.pairs.every(pair=>content.sentencePairs.some(p=>JSON.stringify(p)===JSON.stringify(pair))));else a.ok(content.nonSpellingExercises.some(x=>x.id===e.id&&x.type===e.type));}}
  if(await s.locator('#preview-notes-overlay iframe').count()===0){
   await s.locator('#preview-notes-button').click();
   await s.locator('[data-assigned-note-id="pu2-u9-p109"]').click();
  }
  const f=s.frameLocator('#preview-notes-overlay iframe');
  await f.locator('.hotspot').first().waitFor({timeout:18000});
  a.equal(await f.locator('.note-page').count(),6);
  await f.locator('#reader-study-start').tap();
  await s.locator('#preview-notes-overlay iframe').waitFor({state:'detached'});
  await s.waitForFunction(()=>STUDY_STATE.active&&STUDY_STATE.round==='A');
  const played=await s.evaluate(()=>({id:STUDY_STATE.previewNote.id,words:STUDY_STATE.words,boards:STUDY_STATE.nonSpellingExercises.length,placement:authActiveUser.page}));
  a.equal(played.id,d.id);a.equal(played.words.length,5);a.ok(played.words.every(w=>content.vocab.includes(w)));a.equal(played.boards,5);a.equal(played.placement,"104");
  await s.close();
  const teacher=await c.newPage();
  await teacher.addInitScript(()=>{localStorage.setItem('savedUsers',JSON.stringify([{id:'p110-admin-fixture',name:'Fixture',role:'admin'}]));localStorage.setItem('activeUserId','p110-admin-fixture');});
  await teacher.goto(base+'/teacher_dashboard.html',{waitUntil:'domcontentloaded'});
  await teacher.evaluate(()=>populatePageSelect('settingsPage','PU2','9','109'));
  a.equal(await teacher.locator('#settingsPage').inputValue(),'109');
  await teacher.close();
  for(const thumb of assigned.thumbs) a.equal((await c.request.get(base+'/'+thumb.src)).status(),200);
  const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(base+'/pu2_u9_p109_notes.html');
  a.equal(await p.locator('.hotspot').count(),69);
  for(const [i,page] of d.pages.entries()){
   await p.locator('#page-'+(i+1)+' img').scrollIntoViewIfNeeded();
   await p.waitForFunction(([n,w,h])=>{const im=document.querySelector('#page-'+n+' img');return im?.naturalWidth===w&&im?.naturalHeight===h},[i+1,page.width,page.height]);
  }
  const ids=new Set();
  for(const h of await p.locator('.hotspot').all()){
   const id=await h.getAttribute('data-clip'), clip=d.clips[id];
   await h.evaluate(n=>n.scrollIntoView({block:'center'}));
   a.ok(await h.evaluate(n=>{const r=n.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===n}),id);
   if(noAudio||ids.has(id))continue;
   ids.add(id);
   const before=await p.evaluate(()=>window.__audio.length);
   await h.tap();
   a.equal(await p.locator('#nowPlaying').innerText(),clip.text,id);
   a.ok((await p.locator('#playerStatus').innerText()).includes(clip.translation),id);
   await p.waitForFunction(n=>window.__audio.slice(n).some(x=>x.currentTime>.04),before,{polling:30,timeout:7500});
  }
  if(!noAudio)a.equal(ids.size,67);
  await p.setViewportSize({width:1100,height:900});
  for(const page of await p.locator('.note-page').all()){const h=page.locator('.hotspot').first();await h.evaluate(n=>n.scrollIntoView({block:'center'}));a.ok(await h.evaluate(n=>{const r=n.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===n}));}
  a.deepEqual(errors,[]);
  console.log('Passed p.109 dashboard selection, assigned student preview and existing Study launch, thumbnails, 69 mobile targets'+(noAudio?'':', and 67 playable bilingual clips')+'.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close());
