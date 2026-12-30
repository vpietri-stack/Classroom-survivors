'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{chromium}=require('playwright-core');
const {createServer}=require('./scripts/serve-pu3-u4-p52-local.cjs');
const server=createServer(),qa=path.join(os.tmpdir(),'rama-gap-layout-qa');
fs.mkdirSync(qa,{recursive:true});
(async()=>{
 await new Promise((r,j)=>{server.once('error',j);server.listen(0,'127.0.0.1',r)});
 const url='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--mute-audio']});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  await context.route('**/*',route=>route.request().url().startsWith(url+'/')&&!route.request().url().includes('/models/')?route.continue():route.abort());
  await context.addInitScript(()=>{window.__played=[];const play=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){const p=play.call(this),src=this.src||this.currentSrc;p?.then(()=>window.__played.push(this.currentSrc||src),()=>{});return p;};});
  const page=await context.newPage();page.setDefaultTimeout(15000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url+'/pu3-u4-p52-story-test',{waitUntil:'domcontentloaded'});
  const f=page.frameLocator('#preview-notes-overlay iframe');
  await f.locator('#reader-study-start').waitFor();
  const lesson=await f.locator('body').evaluate(()=>window.RamaSitaLesson);
  assert.equal(lesson.studySections.length,8);
  for(let i=0;i<8;i++){
   const s=lesson.studySections[i],o=lesson.sections[i];
   assert.equal(s.clozeText,o.sentences.map(t=>t.text).join(' '));
   assert.deepEqual(s.answers,o.answers);
   assert.equal(s.studyAudio,o.studyAudio);
   assert.equal(s.gaps.length,s.answers.length);
  }
  const before=await page.evaluate(()=>JSON.stringify(authActiveUser.srState));
  await f.locator('#reader-study-start').tap();
  await page.waitForFunction(()=>STUDY_STATE.active&&STUDY_STATE.parks);
  assert.equal(await page.evaluate(()=>ArticleStudy.active(STUDY_STATE).id),'pu3-u4-p52-story');
  const seen=new Set();
  for(let i=0;i<lesson.words.length;i++){
   await page.waitForFunction(()=>!STUDY_STATE.isTransitioning&&STUDY_STATE.round==='A');
   const target=await page.evaluate(()=>currentTTSWord);
   assert.ok(lesson.words.some(w=>w[0]===target));assert.ok(!seen.has(target),target);seen.add(target);
   await page.locator('#roundA-container').getByRole('button',{name:target,exact:true}).tap();
   if(i<lesson.words.length-1)await page.waitForFunction(prev=>!STUDY_STATE.isTransitioning&&currentTTSWord!==prev,target);
  }
  assert.equal(seen.size,lesson.words.length);
  console.log('PASS all '+seen.size+' actual PU3 vocabulary recognitions before gap fill');
  for(const [i,b] of lesson.studySections.entries()){
   await page.waitForFunction(n=>STUDY_STATE.currentSentenceIndex===n&&!!document.querySelector('.parks-cloze'),i);
   const scan=page.locator('.good-friend-cloze-page img');await scan.evaluate(img=>img.decode());
   assert.ok((await scan.getAttribute('src')).endsWith('/'+b.maskedImage),String(i));
   assert.ok((await page.locator('.parks-cloze details img').getAttribute('src')).endsWith('/'+b.image),String(i));
   assert.equal(await page.locator('.good-friend-scan-gap').count(),b.answers.length);
   await page.locator('.parks-cloze').screenshot({path:path.join(qa,'section-'+(i+1)+'-phone.png')});
   await page.setViewportSize({width:1280,height:900});
   await page.locator('.parks-cloze').screenshot({path:path.join(qa,'section-'+(i+1)+'-desktop.png')});
   assert.ok(await page.locator('.good-friend-scan-gap').evaluateAll(xs=>xs.every(x=>{const box=x.getBoundingClientRect(),p=x.parentElement.getBoundingClientRect();return box.left>=p.left&&box.right<=p.right+.5&&box.top>=p.top&&box.bottom<=p.bottom+.5;})),String(i));
   await page.setViewportSize({width:390,height:844});
   await page.locator('.parks-cloze > button.study-word-tile').click();
   await page.waitForFunction(src=>window.__played.some(v=>v.endsWith(src)),b.studyAudio,{timeout:12000});
   if(i===0){
    const wrong=[b.answers[1],b.answers[0],...b.answers.slice(2)];
    for(const v of wrong)await page.locator('.parks-dock').getByRole('button',{name:v,exact:true}).tap();
    await page.locator('.parks-check').tap();
    await page.waitForFunction(()=>STUDY_STATE.parks.verdict===null&&STUDY_STATE.parks.slots.every(x=>x===null));
   }
   for(const v of b.answers)await page.locator('.parks-dock').getByRole('button',{name:v,exact:true}).tap();
   assert.ok(await page.locator('.good-friend-scan-gap').evaluateAll(xs=>xs.every(x=>{const st=getComputedStyle(x),ctx=document.createElement('canvas').getContext('2d');ctx.font=st.fontWeight+' '+st.fontSize+' '+st.fontFamily;return parseFloat(st.fontSize)>=12&&ctx.measureText(x.textContent).width<=x.clientWidth-1;})), 'untruncated section '+(i+1));
   await page.locator('.parks-cloze').screenshot({path:path.join(qa,'section-'+(i+1)+'-filled.png')});
   await page.locator('.parks-check').tap();
  }
  await page.waitForFunction(()=>document.querySelector('#study-title').textContent.includes('Session Complete'));
  const after=await page.evaluate(()=>({sr:JSON.stringify(authActiveUser.srState),page:authActiveUser.page,notes:authActiveUser.previewNotes,marker:PreviewNotes.completeStudy()}));
  assert.equal(after.sr,before);assert.equal(after.page,'48');assert.ok(after.notes['pu3-u4-p52-story']);assert.equal(after.marker.exerciseCount,8);assert.equal(after.marker.wordCount,lesson.words.length);
  assert.deepEqual(errors,[]);
  console.log('PASS eight text-aligned gap fills, 24 answers, original audio, wrong retry, isolated marker');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());

