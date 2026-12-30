'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {chromium}=require('playwright-core');
const {createServer}=require('./scripts/serve-pu3-u7-p83-local.cjs');
const words=[["Spain","西班牙"],["Spanish","西班牙的；西班牙语"],["tour","游览；观光旅行"],["address","地址"],["boat ride","乘船游览"],["perfect","完美的"],["follow","跟随"],["remember","记得；记住"],["grow up","长大"],["competition","比赛；竞赛"],["prize","奖品；奖项"]];
const context=vm.createContext({TEACHING_CONTENT:{},AVAILABLE_CONTENT:{},window:{}});
for(const f of ['content_pu3.js','non_spelling_content.js'])vm.runInContext(fs.readFileSync(f,'utf8'),context);
const unit=context.TEACHING_CONTENT.PU3[7],pages=Array.from(context.AVAILABLE_CONTENT.PU3[7]);
a.deepEqual(pages,[83,85,86]);a.equal(unit[87],undefined);
a.deepEqual(Array.from(unit[85].vocab),words.map(w=>w[0]));
a.equal(unit[85].sentences.length,7);a.equal(unit[85].sentencePairs.length,7);
a.equal(unit[86].vocab.length,20);a.equal(new Set(unit[86].vocab).size,20);
a.equal(unit[86].sentences.length,9);a.equal(unit[86].sentencePairs.length,9);
const typed=unit[86].nonSpellingExercises.filter(x=>['missing-word','find-fix'].includes(x.type));
a.equal(typed.length,21);a.ok(typed.every(x=>x.srPage==='87'));
const keys=Array.from(context.window.NonSpellingContent.typedSentenceKeys([{book:'PU3',unit:'7',page:'86'}]));
a.deepEqual(keys, [...Array.from({length:11},(_,i)=>'non-spelling:missing-word:pu3:7:87:m'+(i+12)),...Array.from({length:10},(_,i)=>'non-spelling:find-fix:pu3:7:87:f'+(i+19))]);
for(const [w] of words)a.ok(fs.statSync('audio_mp3/'+w+'.mp3').size>500,w);
const server=createServer();
(async()=>{
 await new Promise((r,j)=>{server.once('error',j);server.listen(0,'127.0.0.1',r)});
 const base='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({channel:'msedge',headless:true,args:['--mute-audio']});
 try {
  for(const mode of ['','?lessons=legacy']){
   const c=await b.newContext({viewport:{width:390,height:805},isMobile:true,hasTouch:true});
   await c.route('**/*',r=>r.request().url().startsWith(base+'/')&&!r.request().url().includes('/models/')?r.continue():r.abort());
   const page=await c.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(base+'/'+mode,{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>window.PreviewNotes&&typeof authActiveUser!=='undefined'&&authActiveUser?.page==='85',{},{timeout:18000});
   const result=await page.evaluate((words)=>{
    STUDY_STATE.active=false;selectedClassContent={book:'PU3',unit:'7',page:'85'};
    const all=words.map(([w])=>({w,translation:getLocalTranslation(w,'PU3','vocab'),image:AssetCache.contextualVocabImagePath(w,'PU3','7')||AssetCache.vocabImagePath(w),audio:AssetCache.audioPath(w,'PU3','7')}));
    const remapped=PreviewNotes.remapPlacement({book:'PU3',unit:'7',page:'87'});
    const keys=NonSpellingContent.typedSentenceKeys([remapped]);
    const old=NonSpellingContent.buildPool('PU3','7','86',{pageOnly:true}).entries;
    const eligible=getSortedPagesForBook('PU3').filter(x=>String(x.unit)==='7').map(x=>String(x.page));
    return {all,remapped,keys,eligible,boards:old.length};
   },words);
   a.deepEqual(result.eligible,['83','85','86']);
   a.equal(result.remapped.page,'86');a.deepEqual(result.keys,keys);a.ok(result.boards>=21);
   for(const item of result.all){a.equal(item.translation,words.find(w=>w[0]===item.w)[1],item.w); for(const path of [item.image,item.audio]){const res=await c.request.get(base+'/'+encodeURI(path));a.equal(res.status(),200,path)}}
   a.deepEqual(errors,[]);await c.close();
  }
  const c=await b.newContext();await c.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
  const admin=await c.newPage();
  await admin.addInitScript(()=>{localStorage.setItem('savedUsers',JSON.stringify([{id:'p86-admin-fixture',name:'Fixture',role:'admin'}]));localStorage.setItem('activeUserId','p86-admin-fixture');});
  await admin.goto(base+'/teacher_dashboard.html',{waitUntil:'domcontentloaded'});
  await admin.evaluate(()=>populatePageSelect('settingsPage','PU3','7','87'));
  a.equal(await admin.locator('#settingsPage').inputValue(),'86');
  a.equal(await admin.locator('#settingsPage option:checked').textContent(),'86-87');
  a.equal(await admin.locator('#settingsPage option[value="87"]').count(),0);
  await c.close();
  console.log('Passed PU3 Unit 7 combined checkpoint, 21 old spaced-review keys, all eleven contextual vocabulary media in grouped and legacy modes, and retired p87 dashboard selection.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
