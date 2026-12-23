const assert=require('node:assert/strict'),{chromium}=require('playwright-core');
const {createServer}=require('./scripts/serve-pu3-u4-p50-local.cjs');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const qa=path.join(os.tmpdir(),'pu3-u4-plants-qa');fs.mkdirSync(qa,{recursive:true});
const server=createServer();
(async()=>{
 await new Promise((r,j)=>{server.once('error',j);server.listen(0,'127.0.0.1',r)});
 const url='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--mute-audio']});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844}});
  await context.route('**/*',route=>route.request().url().startsWith(url)&&!route.request().url().includes('/models/')?route.continue():route.abort());
  await context.addInitScript(()=>{window.__played=[];const play=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){let p=play.call(this),s=this.src||this.currentSrc;p?.then(()=>window.__played.push(this.currentSrc||s),e=>(window.__playErrors??=[]).push([s,String(e)]));return p;};});
  const page=await context.newPage();page.setDefaultTimeout(12000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url+'/pu3-u4-p50-plants-test',{waitUntil:'domcontentloaded'});
  const f=page.frameLocator('#preview-notes-overlay iframe');
  await f.locator('.card').first().waitFor();
  const inspect=e=>page.evaluate(e=>document.querySelector('#preview-notes-overlay iframe').contentWindow.eval(e),e);
  const lesson=await inspect('PU3PlantLesson');
  assert.equal(lesson.words.length,37);
  assert.equal(await f.locator('#corePoster .food-hotspot').count(),7);
  assert.equal(lesson.core.sentences[0].text,'Parts of a plant');
  assert.equal(await f.locator('#cards50 .card').count(),15);
  assert.equal(await f.locator('#cards51 .card').count(),16);
  assert.equal(lesson.sections.flatMap(s=>s.sentences).length,22);
  assert.ok(await inspect('Array.from(document.querySelectorAll("main img")).every(x=>!x.getClientRects().length || (x.clientWidth>0 && x.clientWidth<=document.documentElement.clientWidth+1))'));
  console.log('PASS: 6 core parts plus poster title, 31 supporting cards, 22 sentence/title cues at phone width');
  await inspect('Promise.all(Array.from(document.querySelectorAll("main img"),async img=>{img.loading="eager";await img.decode();}))');
  assert.ok(await inspect('Array.from(document.querySelectorAll("main img")).every(img=>img.complete&&img.naturalWidth>0)'));
  await f.locator('#corePoster').screenshot({path:path.join(qa,'core-mobile.png')});
  const played=async(src)=>{await page.waitForFunction(s=>document.querySelector('#preview-notes-overlay iframe').contentWindow.__played.some(v=>v.endsWith(s)),src,{timeout:12000});};
  async function tap(locator,item){
   await locator.click();
   assert.equal(await f.locator('#nowPlaying').textContent(),item.text);
   assert.equal(await f.locator('#food-translation').textContent(),item.zh);
   try{await played(item.audio);}catch(e){console.error('AUDIO FAIL',item.id,item.audio,await inspect('({played:window.__played,errs:window.__playErrors,status:document.querySelector("#playerStatus").textContent})'));throw e;}
  }
  for(const it of lesson.core.sentences){
   const sel=f.locator('#corePoster [data-sentence='+JSON.stringify(it.id)+']');
   await tap(sel,it);assert.equal(await sel.getAttribute('aria-pressed'),'true');
   await f.locator('#closePlayer').click();
  }
  for(const it of lesson.words.slice(6)){
   await tap(f.locator('[data-word-id='+JSON.stringify(it.id)+']'),it);await f.locator('#closePlayer').click();
  }
  console.log('PASS: every core and supporting vocabulary tap plays and translates');
  let chunks=0;
  for(const s of lesson.sections){
   const section=f.locator('[data-section='+JSON.stringify(s.key)+']');await section.screenshot({path:path.join(qa,s.key+'-mobile.png')});
   for(const it of s.sentences){
    const loc=section.locator('[data-sentence='+JSON.stringify(it.id)+']:visible');
    await tap(loc.first(),it);
    assert.equal(await loc.count(),s.key==='carnivorous-intro'?1:it.hotspots.length);
    assert.ok(await loc.evaluateAll(a=>a.every(e=>e.getAttribute('aria-pressed')==='true')));
    for(const [i,c] of it.chunks.entries()){
     await f.locator('#foodChunks button').nth(i).click();await played(c.audio);chunks++;
    }
    await f.locator('#closePlayer').click();
   }
  }
  console.log('PASS: all 22 reading cues, linked line highlights and '+chunks+' phrase clips play');
  const manifest=JSON.parse(fs.readFileSync(path.join(__dirname,lesson.assets,'audio-provenance.json'),'utf8'));
  for(const a of manifest){const buf=fs.readFileSync(path.join(__dirname,lesson.assets,a.file));assert.equal(crypto.createHash('sha256').update(buf).digest('hex'),a.sha256);const rsp=await context.request.head(url+'/'+lesson.assets+a.file);assert.ok(rsp.ok()&&Number(rsp.headers()['content-length'])>500)}
  assert.equal(manifest.length,87);
  for(const w of lesson.words){const r=await context.request.head(url+'/'+w.image);assert.ok(r.ok()&&Number(r.headers()['content-length'])<=100000);}
  console.log('PASS: all 87 audio files verified against hashes; all 37 card images under 100 KB');
  // Desktop navigation and the same actual reader
  await page.setViewportSize({width:1280,height:900});await f.locator('nav a[href="#words"]').click();await f.locator('#cards50').screenshot({path:path.join(qa,'cards-desktop.png')});
  await f.locator('#corePoster [data-sentence="core-title"]').click();
  assert.equal(await f.locator('#nowPlaying').textContent(),'Parts of a plant');await played(lesson.core.sentences[0].audio);await f.locator('#closePlayer').click();
  await f.locator('nav a[href="#article"]').click();
  for(const s of lesson.sections){await f.locator('[data-section='+JSON.stringify(s.key)+']').screenshot({path:path.join(qa,s.key+'-desktop.png')});}
  const last=lesson.sections.at(-1).sentences.at(-1);
  await tap(f.locator('[data-sentence='+JSON.stringify(last.id)+']').first(),last);
  await f.locator('#speed').selectOption('0.75');await f.locator('#replay').click();await f.locator('#stop').click();await f.locator('#closePlayer').click();
  assert.equal(await f.locator('#reader-study-start').textContent(),'开始学习');
  assert.deepEqual(await page.evaluate(()=>({events:window.__pu3LocalSaves.flatMap(x=>x.body.events||[]).filter(e=>e.type!=='device'),notes:authActiveUser.previewNotes,count:authActiveUser.sessionCount,page:authActiveUser.page})),{events:[],notes:{},count:0,page:"48"});
  assert.deepEqual(errors,[]); console.log('PASS: desktop replays, no preview/session credit or progression while reading, no JavaScript errors');

  // Exercise the real detached assigned preview and all 37 recognition items.
  await page.setViewportSize({width:390,height:844});
  const before=await page.evaluate(()=>JSON.stringify(authActiveUser.srState));
  await f.locator('#reader-study-start').click();
  await page.waitForFunction(()=>STUDY_STATE.active&&STUDY_STATE.parks);
  assert.equal(await page.evaluate(()=>ArticleStudy.active(STUDY_STATE).id),'pu3-u4-p50-plants');
  assert.equal(await page.evaluate(()=>ArticleStudy.active(STUDY_STATE).words.length),37);
  assert.equal(await page.evaluate(()=>ArticleStudy.active(STUDY_STATE).exerciseCount),6);
  const seen=new Set();
  for(let i=0;i<37;i++){
    await page.waitForFunction(()=>!STUDY_STATE.isTransitioning);
    const target=await page.evaluate(()=>currentTTSWord);
    assert.ok(lesson.words.some(w=>w.text===target));assert.ok(!seen.has(target),target);seen.add(target);
    if(i===0){
      await page.locator('#roundA-container').screenshot({path:path.join(qa,'recognition-mobile.png')});
    }
    await page.locator('#roundA-container').getByRole('button',{name:target,exact:true}).click();
    if(i<36)await page.waitForFunction(prev=>!STUDY_STATE.isTransitioning&&currentTTSWord!==prev,target);
  }
  assert.equal(seen.size,37);
  console.log('PASS: all 37 approved recognition prompts, including the six core plant parts');
  const boards=lesson.studySections;
  assert.equal(boards.length,6);assert.equal(boards.reduce((n,b)=>n+b.answers.length,0),25);
  for(const [i,b] of boards.entries()){
    await page.waitForFunction(n=>STUDY_STATE.currentSentenceIndex===n&&!!document.querySelector('.parks-cloze'),i);
    const scan=page.locator('.good-friend-cloze-page img');
    assert.ok((await scan.getAttribute('src')).endsWith('/'+b.image));
    await scan.evaluate(img=>img.decode());
    await page.locator('.parks-cloze').screenshot({path:path.join(qa,'study-board-'+(i+1)+'-mobile.png')});
    await page.getByRole('button',{name:'播放本段录音'}).click();
    await page.waitForFunction(src=>window.__played.some(v=>v.endsWith(src)),b.studyAudio);
    if(i===0){
      // An incorrect placement must not count, and all cards return for another try.
      for(const v of [...b.answers].reverse())await page.locator('.parks-dock').getByRole('button',{name:v,exact:true}).click();
      await page.locator('.parks-check').click();
      await page.waitForFunction(()=>STUDY_STATE.parks.slots.every(v=>v===null));
      assert.equal(await page.evaluate(()=>STUDY_STATE.currentSentenceIndex),0);
    }
    for(const v of b.answers)await page.locator('.parks-dock').getByRole('button',{name:v,exact:true}).click();
    assert.ok(await page.locator('.good-friend-scan-gap').evaluateAll(xs=>xs.every(x=>parseFloat(getComputedStyle(x).fontSize)>=8&&x.scrollWidth<=x.clientWidth+1)), 'filled labels are legible and untruncated at phone width');
    await page.locator('.parks-cloze').screenshot({path:path.join(qa,'study-board-'+(i+1)+'-filled.png')});
    await page.locator('.parks-check').click();
  }
  await page.waitForFunction(()=>document.querySelector('#study-title').textContent.includes('Session Complete'));
  const after=await page.evaluate(()=>({sr:JSON.stringify(authActiveUser.srState),page:authActiveUser.page,notes:authActiveUser.previewNotes,count:authActiveUser.sessionCount}));
  assert.equal(after.sr,before,'article completion must not modify normal spaced repetition');
  assert.equal(after.page,'48','earlier regular placement must remain');
  assert.equal(after.notes['pu3-u4-p50-plants'].version,1);assert.equal(Object.keys(after.notes).length,1);
  await page.waitForFunction(()=>window.__pu3LocalSaves.flatMap(x=>x.body.events||[]).some(e=>e.data?.previewNote?.id==='pu3-u4-p50-plants'));
  const events=await page.evaluate(()=>window.__pu3LocalSaves.flatMap(x=>x.body.events||[]).filter(e=>e.data?.previewNote?.id==='pu3-u4-p50-plants'));
  const uniqueEvents=Array.from(new Map(events.map(e=>[e.eventId,e])).values());
  assert.equal(uniqueEvents.length,1,'completion should not duplicate');
  assert.equal(uniqueEvents[0].data.previewNote.wordCount,37);
  assert.equal(uniqueEvents[0].data.previewNote.exerciseCount,6);
  const core=require('./api/src/functions/shared/previewNotesCore');
  assert.equal(core.fromEvents(uniqueEvents)['pu3-u4-p50-plants'].version,1);
  assert.deepEqual(errors,[]);
  console.log('PASS: six actual scanned boards, all 25 answers, replay audio, wrong-answer retry, single isolated completion; p.48 and regular SR untouched');
 } finally {await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
