'use strict';
const a = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const { chromium } = require('playwright-core');
const core = require('./api/src/functions/shared/previewNotesCore');
const d = require('./pu2_u8_p100_notes_data');
const { createServer } = require('./scripts/serve-pu2-u8-p100-local.cjs');
const placement = { book: 'PU2', unit: '8', page: '100' };
const assigned = core.atPage(placement);
a.equal(assigned.id, d.id);
a.ok(!assigned.listenOnly);
a.notEqual(core.atPage({ ...placement, book: 'PU3' }).id, d.id);
a.notEqual(core.atPage({ ...placement, page: '98' }).id, d.id);
a.equal(core.atPage({ ...placement, page: '101' }), undefined);
const ctx = { TEACHING_CONTENT: {}, AVAILABLE_CONTENT: {} };
vm.runInNewContext(fs.readFileSync('content_pu2.js','utf8'),ctx);
a.ok(ctx.AVAILABLE_CONTENT.PU2[8].includes(100));
a.ok(!ctx.AVAILABLE_CONTENT.PU2[8].includes(101));
vm.runInNewContext(fs.readFileSync('non_spelling_content.js','utf8'),Object.assign(ctx,{window:{}}));
const content=ctx.TEACHING_CONTENT.PU2[8];
const zh={'pedestrian crossing':'人行横道','road sign':'道路标志','street lamp':'路灯','bench':'长椅','pavement':'人行道','litter bin':'垃圾桶','traffic lights':'红绿灯'};
a.deepEqual([...content[100].vocab].sort(),Object.keys(zh).sort());
const ids=['F38','F39','M27','M28','M29'];
a.deepEqual(content[100].nonSpellingExercises.map(e=>e.id).sort().join(','),ids.join(','));
for (const e of content[100].nonSpellingExercises) {
  a.equal(e.srPage,'104',e.id);
  a.equal(ctx.window.NonSpellingContent.typedKey(e,placement),('non-spelling:'+e.type+':PU2:8:104:'+e.id).toLowerCase());
}
a.ok(content[104].nonSpellingExercises.every(e=>!ids.includes(e.id)));
a.ok(content[104].vocab.every(w=>!Object.hasOwn(zh,w)));
a.equal(content[104].vocab.length,27);
a.equal(content[104].sentences.length,11);
a.equal(content[104].sentencePairs.length,3);
a.ok(content[95].vocab.includes('road'));
const refs = new Set();
for (const p of d.pages) {
  for (const h of p.hotspots) {
    const [x,y,w,t] = h.rect;
    a.ok(x >= 0 && y >= 0 && w > 0 && t > 0 && x+w <= p.width && y+t <= p.height);
    a.ok(d.clips[h.clip]); refs.add(h.clip);
  }
}
a.equal(refs.size,31);
for (const c of Object.values(d.clips)) {
  a.ok(c.translation.length);
  a.ok(fs.statSync(c.audio).size > 500);
}
a.equal(d.clips['sentence-02'].text,'We cross the road at the pedestrian crossing.');
const server = createServer();
(async () => {
  await new Promise((resolve,reject) => { server.once('error',reject); server.listen(0,'127.0.0.1',resolve); });
  const base='http://127.0.0.1:'+server.address().port;
  const b=await chromium.launch({headless:true,channel:'msedge',args:['--mute-audio']});
  try {
    const c=await b.newContext({viewport:{width:390,height:805}});
    const errors=[];
    await c.route('**/*',r=>r.request().url().startsWith(base+'/')&&!r.request().url().includes('/models/')?r.continue():r.abort());
    await c.addInitScript(()=>{window.__checkedAudio=[];const A=Audio;window.Audio=function(...s){const node=new A(...s);window.__checkedAudio.push(node);return node;};window.Audio.prototype=A.prototype;});
    const emb=await c.newPage();emb.on('pageerror',e=>errors.push(e.message));
    await emb.goto(base+'/pu2-u8-p100-test',{waitUntil:'domcontentloaded'});
    await emb.waitForFunction(()=>window.PreviewNotes&&typeof authActiveUser!=='undefined'&&authActiveUser?.page==='100',{},{timeout:18000});
    a.equal(await emb.evaluate(()=>[selectedClassContent.book,selectedClassContent.unit,selectedClassContent.page].join(':')),'PU2:8:100');
    if (await emb.locator('#preview-notes-overlay iframe').count()===0) {
      await emb.locator('#preview-notes-button').click();
      await emb.locator('[data-note-id="pu2-u8-p100"]').click();
    }
    const frame=emb.frameLocator('#preview-notes-overlay iframe');
    await frame.locator('.hotspot').first().waitFor({timeout:18000});
    a.equal(await frame.locator('.note-page').count(),3);
    a.ok((await emb.locator('#preview-notes-overlay iframe').getAttribute('src')).includes('mode=intro'));
    await frame.locator('#reader-study-start').click();
    await emb.locator('#preview-notes-overlay iframe').waitFor({state:'detached'});
    await emb.waitForFunction(()=>STUDY_STATE.active&&STUDY_STATE.round==='A');
    const study=await emb.evaluate(()=>({id:STUDY_STATE.previewNote.id,words:STUDY_STATE.words,boards:STUDY_STATE.nonSpellingExercises.map(x=>x.id)}));
    a.equal(study.id,'pu2-u8-p100');
    a.equal(study.words.length,5);
    a.ok(study.words.every(w=>Object.hasOwn(zh,w)));
    a.deepEqual(study.boards.sort(),ids);
    for(const [w,translation] of Object.entries(zh)) {
        const src='images/vocab/'+w.replaceAll(' ','-')+'.png';
        const sound='audio_mp3/'+w+'.mp3';
        await emb.evaluate((word)=>{showVocabImage('roundA-image',word,'PU2');showTranslation('roundA-translation',word,'PU2');},w);
        a.equal(await emb.locator('#roundA-translation').textContent(),translation,w);
        await emb.waitForFunction(expected=>{const im=document.querySelector('#roundA-image');return im?.dataset.pendingVocab===expected&&!im.classList.contains('hidden')&&im.naturalWidth>0;},src);
        a.equal((await c.request.get(base+'/'+sound)).status(),200,w);
    }
    await emb.close();
    const teacher=await c.newPage();
    await teacher.addInitScript(()=>{localStorage.setItem('savedUsers',JSON.stringify([{id:'p100-fixture',name:'Fixture',role:'admin'}]));localStorage.setItem('activeUserId','p100-fixture');});
    await teacher.goto(base+'/teacher_dashboard.html',{waitUntil:'domcontentloaded'});
    await teacher.evaluate(()=>populatePageSelect('settingsPage','PU2','8','100'));
    a.equal(await teacher.locator('#settingsPage').inputValue(),'100');
    await teacher.close();
    const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));
    await p.goto(base+'/pu2_u8_p100_notes.html');
    a.equal(await p.locator('.hotspot').count(),44);
    for (const [i,datum] of d.pages.entries()) {
      await p.locator('#page-'+(i+1)+' img').scrollIntoViewIfNeeded();
      await p.waitForFunction(([n,w,h])=>{const a=document.querySelector('#page-'+n+' img');return a?.naturalWidth===w&&a?.naturalHeight===h;},[i+1,datum.width,datum.height]);
    }
    const played = new Set();
    for (const h of await p.locator('.hotspot').all()) {
      const id=await h.getAttribute('data-clip'), clip=d.clips[id];
      await h.evaluate(node=>node.scrollIntoView({block:'center'}));
      a.ok(await h.evaluate(node=>{const r=node.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===node;}),id);
      if (played.has(id)) continue;
      played.add(id);
      const before=await p.evaluate(()=>window.__checkedAudio.length);
      await h.click();
      a.equal(await p.locator('#nowPlaying').innerText(),clip.text,id);
      a.match(await p.locator('#playerStatus').innerText(),new RegExp(clip.translation));
      await p.waitForFunction(n=>window.__checkedAudio.slice(n).some(x=>x.currentTime>.04),before,{polling:32,timeout:7000});
    }
    a.equal(played.size,31);
    await p.setViewportSize({width:1280,height:900});
    await p.locator('#zoom').selectOption('1.5');
    await p.locator('#page-1 [data-clip="vocab-03"]').click();
    a.equal(await p.locator('#nowPlaying').innerText(),'zebra crossing');
    await p.locator('#replay').click();
    await p.waitForFunction(()=>window.__checkedAudio.at(-1)?.currentTime>.05);
    await p.locator('#stop').click();
    a.ok(await p.locator('#stop').isDisabled());
    a.deepEqual(errors,[]);
    console.log('Verified the p.100 assignment, Study launch, all seven Study illustrations/translations and five boards, all 44 mobile tap zones and 31 playable bilingual clips, and desktop zoom/replay.');
  } finally { await b.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close());
