'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright-core');
const root=path.resolve(__dirname,'..');
const {createServer}=require(path.join(root,'scripts/serve-pu3-u8-p95-local.cjs'));
const lesson=require(path.join(root,'pu3_u8_p95_notes_data.js'));
const catalog=require(path.join(root,'api/src/functions/shared/previewNotesCore.js'));
assert.equal(catalog.atPage({book:'PU3',unit:'8',page:'95'}).id,lesson.id);
assert.equal(lesson.pages.length,4);
assert.equal(Object.keys(lesson.clips).length,46);
let count=0;
for(const p of lesson.pages)for(const h of p.hotspots){
 const [x,y,w,hg]=h.rect;
 assert(x>=0&&y>=0&&w>0&&hg>0&&x+w<=p.width&&y+hg<=p.height);
 assert(lesson.clips[h.clip]?.translation);
 assert(fs.statSync(path.join(root,lesson.clips[h.clip].audio)).size>1000);
 count++;
}
(async()=>{
 const server=createServer();
 let browser;
 try{
  await new Promise((r,j)=>{server.on('error',j);server.listen(0,'127.0.0.1',r)});
  const base='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({channel:'msedge',headless:true,args:['--mute-audio']});
  const c=await browser.newContext({viewport:{width:390,height:844}});
  await c.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
  await c.addInitScript(()=>{window.__audio=[];const a=window.Audio;window.Audio=function(...v){const m=new a(...v);m.addEventListener('playing',()=>window.__audio.push(decodeURI(m.currentSrc)));return m;};window.__speech=[];window.addEventListener('notes-select',e=>window.__speech.push(e.detail.id));});
  const page=await c.newPage(),errs=[];
  page.on('pageerror',e=>errs.push(e.message));
  for(const t of catalog.find(lesson.id).thumbs){const resp=await page.request.get(base+'/'+t.src);assert.equal(resp.status(),200);assert.equal(resp.headers()['content-type'],'image/webp');}
  await page.goto(base+'/pu3-u8-p95-test');
  const frame=page.locator('#preview-notes-overlay iframe');
  await frame.waitFor({timeout:25000});
  assert((await frame.getAttribute('src')).includes('pu3_u8_p95_notes.html'));
  const r=page.frameLocator('#preview-notes-overlay iframe');
  assert.equal(await r.locator('.hotspot').count(),count);
  const clips=new Set();
  for(let i=0;i<lesson.pages.length;i++){
   const p=lesson.pages[i];
   const section=r.locator('#page-'+(i+1));
   await section.locator('img').scrollIntoViewIfNeeded();
   await section.locator('img').evaluate(img=>img.decode());
   assert.deepEqual(await section.locator('img').evaluate(img=>[img.naturalWidth,img.naturalHeight]),[p.width,p.height]);
   for(const [j,h] of p.hotspots.entries()){
    const button=section.locator('.hotspot').nth(j);
    await button.scrollIntoViewIfNeeded();
    const spot=await button.evaluate(el=>{const b=el.getBoundingClientRect();return el===document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)});
    assert(spot,'centre not tappable: '+h.clip);
    const playing=r.locator('#nowPlaying');
    await playing.evaluate(()=>{window.__audio.length=0;});
    await button.click();
    assert.equal(await playing.textContent(),lesson.clips[h.clip].text);
    await playing.evaluate((el,{part,zh})=>new Promise((ok,bad)=>{
     const start=Date.now();const step=()=>{
      if(window.__audio.some(x=>x.endsWith(part))&&document.querySelector('#playerStatus').textContent.includes(zh))return ok(true);
      if(Date.now()-start>5000)return bad(Error('playback or translation missing: '+part));
      setTimeout(step,30);
     };step();
    }),{part:lesson.clips[h.clip].audio,zh:lesson.clips[h.clip].translation});
    clips.add(h.clip);
   }
  }
  assert.equal(clips.size,46);
  await r.locator('#zoom').selectOption('1.5');
  assert.equal(await r.locator('html').evaluate(el=>el.style.getPropertyValue('--zoom')),'1.5');
  await r.locator('#zoom').selectOption('1');
  await r.locator('#reader-study-start').click();
  await page.waitForFunction(()=>STUDY_STATE.active&&STUDY_STATE.round==='A'&&!document.getElementById('preview-notes-overlay'),undefined,{timeout:15000});
  const result=await page.evaluate(()=>({assignment:selectedClassContent,words:STUDY_STATE.words.length,boards:STUDY_STATE.nonSpellingExercises.map(({book,unit,page})=>[book,unit,page])}));
  assert.equal(result.words,5);assert.equal(result.boards.length,5);assert(result.boards.every(x=>x.join(':')==='PU3:8:95'));
  await page.evaluate(()=>{localStorage.setItem('savedUsers',JSON.stringify([{id:'local-teacher',name:'Local Teacher',role:'BM'}]));localStorage.setItem('activeUserId','local-teacher')});
  await page.goto(base+'/teacher_dashboard.html');
  await page.waitForFunction(()=>typeof onSettingsBookChange==='function'&&typeof onSettingsUnitChange==='function'&&AVAILABLE_CONTENT.PU3,undefined,{timeout:12000});
  const opts=await page.evaluate(()=>{
    const book=document.querySelector('#settingsBook');
    if(!Array.from(book.options).some(o=>o.value==='PU3'))book.append(new Option('Power Up 3','PU3'));
    book.value='PU3';onSettingsBookChange();document.querySelector('#settingsUnit').value='8';onSettingsUnitChange();
    return Array.from(document.querySelector('#settingsPage').options).map(o=>o.value);
  });
  assert(opts.includes('95'),'teacher dashboard has p95');
  assert(!errs.length,errs.join('\n'));
  console.log(JSON.stringify({posters:4,hotspots:count,actualPlayback:clips.size,study:result,teacherPage95:true}));
 }finally{if(browser)await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
