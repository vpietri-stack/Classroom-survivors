'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {chromium}=require('playwright-core');
const {createServer}=require('./scripts/serve-think0-u5-p51-p52-local.cjs');
const c=vm.createContext({TEACHING_CONTENT:{},AVAILABLE_CONTENT:{}});
vm.runInContext(fs.readFileSync('content_think0.js','utf8'),c);
const all=c.TEACHING_CONTENT.Think0[5];
const server=createServer();
(async()=>{
  await new Promise((res,rej)=>{server.once('error',rej);server.listen(0,'127.0.0.1',res)});
  const base='http://127.0.0.1:'+server.address().port;
  const b=await chromium.launch({headless:true,channel:'msedge',args:['--mute-audio']});
  try{
    for(const p of (process.argv[2] ? [Number(process.argv[2])] : [51,52])){
      const session=await b.newContext({viewport:{width:390,height:805},isMobile:true,hasTouch:true});
      await session.route('**/*',r=>r.request().url().startsWith(base+'/')&&!r.request().url().includes('/models/')?r.continue():r.abort());
      const page=await session.newPage(),errors=[]; page.on('pageerror',e=>errors.push(e.message));
      await page.goto(base+'/think0-u5-p51-p52-test?page='+p,{waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>window.PreviewNotes&&typeof authActiveUser!=='undefined'&&authActiveUser?.page==='50',{},{timeout:30000});
      const id='think0-u5-p'+p;
      const samples=await page.evaluate(id=>Array.from({length:25},()=>PreviewNotes.prepareStudy(id)),id);
      for(const s of samples){
         assert.equal(s.context.page,String(p));assert.equal(s.words.length,p===51?4:5);assert.ok(s.words.every(w=>all[p].vocab.includes(w)));assert.equal(s.exercises.length,5);
         for(const e of s.exercises){assert.equal(e.page,String(p));if(e.type==='sentence-match')assert.equal(e.pairs.length,3);}
      }
      await page.locator('#preview-notes-overlay iframe').waitFor({timeout:20000});
      const frame=page.frameLocator('#preview-notes-overlay iframe');
      await frame.locator('.note-page img').first().waitFor({timeout:20000});
      await frame.locator('#reader-study-start').tap();
      await page.locator('#preview-notes-overlay iframe').waitFor({state:'detached'});
      await page.waitForFunction(()=>STUDY_STATE.active&&STUDY_STATE.round==='A',null,{timeout:30000});
      const launch=await page.evaluate(()=>({id:STUDY_STATE.previewNote.id,words:STUDY_STATE.words,boards:STUDY_STATE.nonSpellingExercises.length,placement:authActiveUser.page}));
      assert.equal(launch.id,id);assert.equal(launch.words.length,p===51?4:5);assert.ok(launch.words.every(w=>all[p].vocab.includes(w)));assert.equal(launch.boards,5);assert.equal(launch.placement,'50');
      const details=await page.evaluate(words=>words.map(word=>({word,translation:getLocalTranslation(word,'Think0'),image:AssetCache.contextualVocabImagePath(word,'Think0','5')})),all[p].vocab);
      for(const x of details){assert.ok(x.translation);const r=await session.request.get(base+'/'+x.image);assert.equal(r.status(),200,x.image);assert.ok((await r.body()).length<100000,x.image);}
      const authored=await page.evaluate(p=>NonSpellingContent.buildPool('Think0',5,p,{pageOnly:true}).entries.map(e=>e.item).filter(e=>e.type==='missing-word'||e.type==='find-fix'),p);
      assert.equal(authored.length,12);
      await page.evaluate(()=>{const box=document.createElement('div');box.id='local-typed-test';Object.assign(box.style,{position:'fixed',inset:'0',zIndex:'999999',background:'white',overflow:'auto'});document.body.append(box);});
      for(const item of authored){
        await page.evaluate(item=>NonSpellingWidget.mount(document.getElementById('local-typed-test'),item,{presentation:'game',onCheck(){},onNext(){}}),item);
        if(item.answers){
          for(const [index,answer] of item.answers.entries()){
            await page.locator('#local-typed-test [data-box="'+index+'"]').click();
            await page.keyboard.type(answer.slice((item.prefixes||[])[index]?.length||0));
          }
        }else{
          const index=Number.isInteger(item.wrongIndex)?item.wrongIndex:item.sentence.split(' ').findIndex(w=>w.replace(/[.,!?]+$/,'').toLowerCase()===item.wrongWord);
          assert.ok(index>=0,item.id);
          await page.locator('#local-typed-test [data-word="'+index+'"]').click();await page.locator('#local-typed-test #bin').click();await page.keyboard.type(item.answer);
        }
        await page.locator('#local-typed-test #check').click();
        assert.ok(await page.evaluate(()=>NonSpellingWidget.getState().solved),'Page '+p+' '+item.id+' solves');
      }
      console.log('Passed all 12 authored Missing Word/Find & Fix boards through the real widget for page '+p);
      assert.deepEqual(errors,[]);console.log('Passed app fixture page '+p+': independent preview Study, 25 samples, correct translations, 5 boards, original study placement and all vocabulary image requests.');
      await session.close();
    }
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
