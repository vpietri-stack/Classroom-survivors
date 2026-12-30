'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),{chromium}=require('playwright-core');
const {createServer}=require('./scripts/serve-think1-u10-previews-local.cjs');
const server=createServer(), qa=path.join(os.tmpdir(),'think1-town-forum-qa');
fs.mkdirSync(qa,{recursive:true});
(async()=>{
 await new Promise((r,j)=>{server.once('error',j);server.listen(0,'127.0.0.1',r)});
 const url='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--mute-audio']});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  await context.route('**/*',route=>route.request().url().startsWith(url+'/')&&!route.request().url().includes('/models/')?route.continue():route.abort());
  await context.addInitScript(()=>{window.__played=[];window.__audio=[];const A=Audio;window.Audio=function(...args){const a=new A(...args);window.__audio.push(a);return a};window.Audio.prototype=A.prototype;const play=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){let p=play.call(this),s=this.src||this.currentSrc;p?.then(()=>window.__played.push(this.currentSrc||s),e=>(window.__playErrors??=[]).push([s,String(e)]));return p;};});
  const page=await context.newPage();page.setDefaultTimeout(15000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url+'/think1-u10-p96-test',{waitUntil:'domcontentloaded'});
  const f=page.frameLocator('#preview-notes-overlay iframe');
  await f.locator('.forum-card').first().waitFor();
  const inspect=e=>page.evaluate(e=>document.querySelector('#preview-notes-overlay iframe').contentWindow.eval(e),e);
  const lesson=await inspect('Think1TownForumLesson'), manifest=JSON.parse(fs.readFileSync('think1_u10_reader_assets/town-forum.json','utf8'));
  assert.equal(lesson.words.length,28);assert.equal(lesson.studySections.length,7);
  assert.equal(await f.locator('.forum-card').count(),28);assert.equal(await f.locator('.forum-section').count(),7);
  await inspect('Promise.all(Array.from(document.querySelectorAll("main img"),async img=>{img.loading="eager";await img.decode();}))');
  assert.ok(await inspect('Array.from(document.querySelectorAll(".forum-card img")).every(img=>img.complete&&img.naturalWidth===320&&img.naturalHeight===320&&img.clientWidth>0&&Math.abs(img.clientWidth-img.clientHeight)<2)'));
  await f.locator('.forum-word-group').first().screenshot({path:path.join(qa,'cards-mobile.png')});
  const normal=s=>s.replace(/\s+/g,' ').trim();
  const awaitAudio=async()=>page.waitForFunction(()=>document.querySelector('#preview-notes-overlay iframe').contentWindow.__audio.some(a=>!a.paused&&a.duration>.1&&a.currentTime>.02),{},{timeout:12000});
  for(const w of lesson.words){
   await f.locator('[data-word-id='+JSON.stringify(w.id)+']').tap();
   assert.equal(normal(await f.locator('#nowPlaying').textContent()),normal(w.text));
   assert.equal(normal(await f.locator('#translation').textContent()),normal(w.zh));
   await awaitAudio();
   await f.locator('#closePlayer').tap();
  }
  console.log('PASS all 28 square illustrated vocabulary cards and English playback at phone width');
  for(const s of lesson.sections){
   for(const id of s.cueIds){
    const c=manifest.cues.find(c=>c.id===id),loc=f.locator('.forum-line[data-sentence='+JSON.stringify(id)+']');
    await loc.tap();
    assert.equal(normal(await f.locator('#nowPlaying').textContent()),normal(c.en));
    await awaitAudio();
    await f.locator('#closePlayer').tap();
   }
  }
  // Original scan and one cut phrase from the unmodified official audio pack.
  await f.locator('#originalReader summary').tap();
  await f.locator('#fit').tap();
  await f.locator('#hotspots .hotspot').first().tap();
  await awaitAudio();
  await f.locator('#closePlayer').tap();
  console.log('PASS all original sentence cues and original interactive page');
  const provenance=JSON.parse(fs.readFileSync('think1_u10_p96_assets/audio-provenance.json','utf8'));
  assert.equal(provenance.length,35);
  for(const item of provenance)assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join('think1_u10_p96_assets',item.file))).digest('hex'),item.sha256,item.file);
  await page.setViewportSize({width:1280,height:900});
  await f.locator('.forum-word-group').first().screenshot({path:path.join(qa,'cards-desktop.png')});
  await f.locator('.forum-section').first().screenshot({path:path.join(qa,'article-desktop.png')});
  await page.setViewportSize({width:390,height:844});
  const before=await page.evaluate(()=>JSON.stringify(authActiveUser.srState));
  await f.locator('#reader-study-start').tap();
  await page.waitForFunction(()=>STUDY_STATE.active&&STUDY_STATE.parks);
  assert.equal(await page.evaluate(()=>ArticleStudy.active(STUDY_STATE).id),'think1-u10-town-forum');
  assert.equal(await page.evaluate(()=>ArticleStudy.active(STUDY_STATE).words.length),28);
  const seen=new Set();
  for(let i=0;i<28;i++){
   await page.waitForFunction(()=>!STUDY_STATE.isTransitioning);
   const target=await page.evaluate(()=>currentTTSWord);
   assert.ok(lesson.words.some(w=>w.text===target));assert.ok(!seen.has(target),target);seen.add(target);
   await page.locator('#roundA-container').getByRole('button',{name:target,exact:true}).tap();
   if(i<27)await page.waitForFunction(prev=>!STUDY_STATE.isTransitioning&&currentTTSWord!==prev,target);
  }
  assert.equal(seen.size,28);
  console.log('PASS 28 recognition prompts through actual ArticleStudy');
  for(const [i,b] of lesson.studySections.entries()){
   await page.waitForFunction(n=>STUDY_STATE.currentSentenceIndex===n&&!!document.querySelector('.parks-cloze'),i);
   const scan=page.locator('.good-friend-cloze-page img');await scan.evaluate(img=>img.decode());
   assert.ok((await scan.getAttribute('src')).endsWith('/'+b.maskedImage),b.key);
   assert.ok((await page.locator('.parks-cloze details img').getAttribute('src')).endsWith('/'+b.image),b.key+' reveal');
   assert.ok(await page.locator('.good-friend-scan-gap').evaluateAll(xs=>xs.every(x=>getComputedStyle(x).alignItems==='center'&&getComputedStyle(x).justifyContent==='center')),b.key+' centered slots');
   await page.locator('.parks-cloze').screenshot({path:path.join(qa,'section-'+(i+1)+'.png')});
   await page.setViewportSize({width:1280,height:900});
   await page.locator('.parks-cloze').screenshot({path:path.join(qa,'section-'+(i+1)+'-desktop.png')});
   assert.ok(await page.locator('.good-friend-scan-gap').evaluateAll(xs=>xs.every(x=>{const box=x.getBoundingClientRect(),p=x.parentElement.getBoundingClientRect();return box.left>=p.left&&box.right<=p.right+.5&&box.top>=p.top&&box.bottom<=p.bottom+.5;})),b.key+' masks inside desktop reading area');
   await page.setViewportSize({width:390,height:844});

   // Listen to this precise section; prove the expected local original speech file plays.
   await page.getByRole('button',{name:'播放本段录音',exact:true}).click();
   await page.waitForFunction(src=>window.__played.some(v=>v.endsWith(src)),b.studyAudio,{timeout:12000});
   for(const v of b.answers)await page.locator('.parks-dock').getByRole('button',{name:v,exact:true}).tap();
   assert.ok(await page.locator('.good-friend-scan-gap').evaluateAll(xs=>xs.every(x=>{const st=getComputedStyle(x),ctx=document.createElement('canvas').getContext('2d');ctx.font=st.fontWeight+' '+st.fontSize+' '+st.fontFamily;return parseFloat(st.fontSize)>=12&&ctx.measureText(x.textContent).width<=x.clientWidth-1;})),b.key+' untruncated labels at phone width');
   await page.locator('.parks-cloze').screenshot({path:path.join(qa,'section-'+(i+1)+'-filled.png')});
   await page.locator('.parks-check').tap();
  }
  await page.waitForFunction(()=>document.querySelector('#study-title').textContent.includes('Session Complete'));
  const after=await page.evaluate(()=>({sr:JSON.stringify(authActiveUser.srState),page:authActiveUser.page,notes:authActiveUser.previewNotes,count:authActiveUser.sessionCount}));
  assert.equal(after.sr,before);assert.equal(after.page,'94');assert.equal(after.notes['think1-u10-town-forum'].version,2);
  assert.deepEqual(errors,[]);
  console.log('PASS seven original section gap fills, correct completion, no regular placement/SR changes');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
