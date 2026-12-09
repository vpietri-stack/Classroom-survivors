'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {chromium}=require('playwright-core');
const d=require('./pu1_u5_p66_notes_data');
const core=require('./api/src/functions/shared/previewNotesCore');
const {createServer}=require('./scripts/serve-pu1-u5-p66-local.cjs');
const placement={book:'PU1',unit:'5',page:'66'};
const note=core.atPage(placement);
a.equal(note.id,d.id);
a.ok(note.listenOnly&&!note.libraryOnly);
a.equal(note.thumbs.length,2);
const ctx=vm.createContext({TEACHING_CONTENT:{},AVAILABLE_CONTENT:{},window:{}});
for(const f of ['content_pu1.js','non_spelling_content.js'])vm.runInContext(fs.readFileSync(f,'utf8'),ctx);
a.ok(ctx.AVAILABLE_CONTENT.PU1[5].includes(66));
for(const value of Object.values(ctx.TEACHING_CONTENT.PU1[5][66]))a.equal(value.length,0);
const noAudio=process.argv.includes('--no-audio'), refs=new Set();
for(const p of d.pages)for(const h of p.hotspots){
 const [x,y,w,t]=h.rect;a.ok(x>=0&&y>=0&&w>0&&t>0&&x+w<=p.width&&y+t<=p.height,h.clip);
 refs.add(h.clip); const clip=d.clips[h.clip];a.ok(clip.translation);
 if(!noAudio)a.ok(fs.statSync(clip.audio).size>500,h.clip);
}
a.equal(refs.size,21);
a.equal(d.clips['spell-purple'].text,'P–U–R–P–L–E');
const server=createServer();
(async()=>{
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
 const base='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({channel:'msedge',headless:true,args:['--mute-audio']});
 try {
  const c=await b.newContext({viewport:{width:390,height:805},isMobile:true,hasTouch:true});
  await c.route('**/*',r=>r.request().url().startsWith(base+'/')&&!r.request().url().includes('/models/')?r.continue():r.abort());
  await c.addInitScript(()=>{window.__clips=[];const A=Audio;window.Audio=function(...s){const o=new A(...s);window.__clips.push(o);return o};window.Audio.prototype=A.prototype});
  const errors=[];
  const s=await c.newPage();s.on('pageerror',e=>errors.push(e.message));
  await s.goto(base+'/pu1-u5-p66-test',{waitUntil:'domcontentloaded'});
  await s.waitForFunction(()=>window.PreviewNotes&&typeof authActiveUser!=='undefined'&&authActiveUser?.page==='66',{},{timeout:18000});
  a.equal(await s.evaluate(()=>[selectedClassContent.book,selectedClassContent.unit,selectedClassContent.page].join(':')),'PU1:5:66');
  if (await s.locator('#preview-notes-overlay iframe').count()===0) {
   await s.locator('#preview-notes-button').tap();
   await s.locator('[data-note-id="pu1-u5-p66"]').tap();
  }
  const frame=s.frameLocator('#preview-notes-overlay iframe');
  await frame.locator('.hotspot').first().waitFor({timeout:18000});
  a.equal(await frame.locator('.note-page').count(),3);
  a.match(await s.locator('#preview-notes-overlay iframe').getAttribute('src'),/mode=review.*study=regular/);
  async function seed(p,page){
   await p.evaluate((page)=>{
    selectedClassContent={book:'PU1',unit:'5',page};
    authActiveUser.sessionCount=20;
    authActiveUser.srState.vocab[itemKey('kite')]={stage:1, correctness:0, nextSession:1, lastSession:0};
    let n=147017; Math.random=()=>((n=(1664525*n+1013904223)>>>0)/4294967296);
    const ordinary=(window.__p66OriginalInit ||= initStudyMode);
    window.__regularCalls=[];
    window.initStudyMode=function(...args){
     window.__regularCalls.push({args,placement:{...selectedClassContent},sr:JSON.stringify(authActiveUser.srState),count:getCurrentSession()});
     return ordinary(...args);
    };
   },page);
  }
  const snapshot=p=>p.evaluate(()=>({
   calls:window.__regularCalls, round:STUDY_STATE.round, words:STUDY_STATE.words,
   sentences:STUDY_STATE.sentences, boards:STUDY_STATE.nonSpellingExercises,
   note:STUDY_STATE.previewNote, placement:selectedClassContent
  }));
  for(const page of ['66','57']){
   if(page==='57')await s.evaluate(()=>{exitStudyMode();PreviewNotes.openNote('pu1-u5-p66',true);});
   await seed(s,page);
   const main=await c.newPage();
   await main.goto(base+'/pu1-u5-p66-test',{waitUntil:'domcontentloaded'});
   await main.waitForFunction(()=>window.PreviewNotes&&typeof authActiveUser!=='undefined'&&authActiveUser?.page==='66');
   await main.evaluate(()=>PreviewNotes.close());
   await seed(main,page);
   await main.locator('#startScreen button[onclick="initStudyMode()"]').first().evaluate(button=>button.click());
   await main.waitForFunction(()=>STUDY_STATE.active&&window.__regularCalls.length===1);
   await frame.locator('#reader-study-start').tap();
   await s.locator('#preview-notes-overlay iframe').waitFor({state:'detached'});
   await s.waitForFunction(()=>STUDY_STATE.active&&STUDY_STATE.round==='A');
   const actual=await snapshot(s),expected=await snapshot(main);
   a.equal(actual.calls.length,1);
   a.deepEqual(actual.calls[0].args,[]);
   a.equal(actual.note,null);
   a.equal(actual.placement.page,page);
   a.equal(actual.words.length,5);
   a.deepEqual(actual,expected);
   await main.close();
  }
  await s.close();
  const teacher=await c.newPage();
  await teacher.addInitScript(()=>{localStorage.setItem('savedUsers',JSON.stringify([{id:'p66-admin-fixture',name:'Fixture',role:'admin'}]));localStorage.setItem('activeUserId','p66-admin-fixture')});
  await teacher.goto(base+'/teacher_dashboard.html',{waitUntil:'domcontentloaded'});
  await teacher.evaluate(()=>populatePageSelect('settingsPage','PU1','5','66'));
  a.equal(await teacher.locator('#settingsPage').inputValue(),'66');
  await teacher.close();
  for(const t of note.thumbs)a.equal((await c.request.get(base+'/'+t.src)).status(),200);
  const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.goto(base+'/pu1_u5_p66_notes.html');
  a.equal(await p.locator('.hotspot').count(),22);
  for(let i=0;i<3;i++){
   const im=p.locator('#page-'+(i+1)+' img');
   await im.scrollIntoViewIfNeeded();
   await p.waitForFunction(n=>{const im=document.querySelector('#page-'+n+' img');return im?.naturalWidth===1024&&im?.naturalHeight===1536},i+1);
  }
  const played=new Set();
  for(const h of await p.locator('.hotspot').all()){
   const id=await h.getAttribute('data-clip'), clip=d.clips[id];
   await h.evaluate(n=>n.scrollIntoView({block:'center'}));
   a.ok(await h.evaluate(n=>{const r=n.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===n}),id);
   if(noAudio||played.has(id))continue;
   played.add(id);const before=await p.evaluate(()=>window.__clips.length);await h.tap();
   a.equal(await p.locator('#nowPlaying').innerText(),clip.text,id);
   a.ok((await p.locator('#playerStatus').innerText()).includes(clip.translation),id);
   await p.waitForFunction(n=>window.__clips.slice(n).some(x=>x.currentTime>.04),before,{polling:30,timeout:7500});
  }
  if(!noAudio)a.equal(played.size,21);
  a.deepEqual(errors,[]);
  console.log('Passed assignable p.66, normal Study from footer across two placements, matching main-menu selection, 3 posters, 2 textbook thumbnails, 22 mobile hit areas'+(noAudio?'':', and 21 playable clips')+'.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
