'use strict';
// Loopback fixture only: no production network or student accounts.
const a=require('node:assert/strict'), {chromium}=require('playwright-core');
const {createServer}=require('./scripts/serve-pu2-u9-p107-local.cjs');
const server=createServer();
const cases=[
 ['PU2','6','74','7','weather','\u5929\u6c14','pu2-u6-p74-weather-square.webp','weather-study'],
 ['PU2','6','74','7','weather report','\u5929\u6c14\u9884\u62a5','pu2-u6-p74-weather-report.webp','weather-report'],
 ['PU2','6','74','7','weather map','\u5929\u6c14\u56fe','pu2-u6-p74-weather-map.webp','weather-map'],
 ['PU2','6','74','7','cool','\u51c9\u723d\u7684','pu2-u6-p74-cool.webp','cool'],
 ['PU3','5','59','6','rubber','\u6a61\u80f6','pu3-u5-rubber-material.webp'],
 ['PU3','5','60','6','card','\u786c\u5361\u7eb8','pu3-u5-card-material.webp'],
 ['PU3','5','60','6','glass','\u73bb\u7483','pu3-u5-glass-material.webp'],
 ['PU3','6','71','7','study','\u5b66\u4e60']
];
(async()=>{
 let browser;
 try{
 await new Promise((r,j)=>{server.once('error',j);server.listen(process.env.BANBAN_REVIEW_TEST_PORT||17932,'127.0.0.1',r)});const base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({channel:'msedge',headless:true,args:['--mute-audio']});
 const c=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:805},hasTouch:true});
 await c.route('**/*',r=>r.request().url().startsWith(base+'/')&&!/(models|speech_option1)\//.test(r.request().url())?r.continue():r.abort());
 const p=await c.newPage(),errors=[];p.setDefaultTimeout(9000);p.on('pageerror',e=>errors.push(e.message));
 await p.goto(base+'/'+(process.env.BANBAN_REVIEW_LEGACY==='1'?'?lessons=legacy':''),{waitUntil:'domcontentloaded'});
 await p.waitForFunction(()=>window.PreviewNotes&&typeof authActiveUser!=='undefined'&&authActiveUser?.page==='104');
 await p.evaluate(async()=>{
   if(window.LessonLoader) await LessonLoader.ensure(authActiveUser,['PU1','PU2','PU3','Think0','Think1','Think2']);
   window.__auditAudioPaths=[];const original=AssetCache.getCached;
   AssetCache.getCached=function(path){__auditAudioPaths.push(path);return original.call(this,path)};
   window.StudyRecovery=null;window.GameRecovery=null;
 });
 for(const [book,unit,sourcePage,next,word,gloss,image,audio] of (process.argv.includes('--weather-only')?cases.slice(0,4):cases)){
   const e=await p.evaluate(([book,next,word])=>{
     stopPromptAudio();STUDY_STATE.active=false;
     const placement={book,unit:next,page:String(AVAILABLE_CONTENT[book][next][0])};
     Object.assign(authActiveUser,placement);selectedClassContent=placement;
     authActiveUser.srState={vocab:{[itemKey(word)]:{dueAfterSession:0,lastResult:'failure',interval:0}},sentences:{},sentencePairs:{}};
     if(!initStudyMode()||!STUDY_STATE.words.includes(word))throw Error('Study did not draw '+word);
     currentTTSWord=word;showStudyRecognitionClue(word);stopPromptAudio();
     __auditAudioPaths.length=0;prepareStudyCue(word,true);playTTS();
     const result={context:getPracticeItemContext(word),placement,gloss:document.getElementById('roundA-translation').textContent,image:document.getElementById('roundA-image').dataset.pendingVocab,audio:[...__auditAudioPaths]};
     stopPromptAudio();
     // Persist the actual renderer snapshot, advance the live assignment, then
     // restore the old queued placement. Its review item must not change sense.
     const checkpoint=StudyRuntime.capture();
     StudyRuntime.suspend();
     selectedClassContent={book,unit:'9',page:String(AVAILABLE_CONTENT[book][9][0])};
     StudyRuntime.restore(checkpoint);
     result.resume={
       context:getPracticeItemContext(word),
       word:currentTTSWord,
       gloss:document.getElementById('roundA-translation').textContent,
       image:document.getElementById('roundA-image').dataset.pendingVocab
     };
     stopPromptAudio();return result;
   },[book,next,word]);
   a.equal(e.context.book,book);a.equal(e.context.unit,unit);a.equal(e.context.page,sourcePage);
   a.ok(e.gloss.includes(gloss),word+': '+e.gloss);
   a.deepEqual(e.resume,{context:e.context,word,gloss:e.gloss,image:e.image});
   if(image)a.equal(e.image,'images/vocab/'+image);
   if(audio)a.ok(e.audio.includes('pu2_u6_p74_assets/audio/'+audio+'.mp3'));
   if(image&&!(book==='PU3'&&process.argv.includes('--context-only')))await p.waitForFunction(path=>{const el=document.getElementById('roundA-image');return el.dataset.pendingVocab===path&&!el.classList.contains('hidden')&&el.naturalWidth>0;},e.image);
   const g=await p.evaluate(([word,placement])=>{
     stopPromptAudio();STUDY_STATE.active=false;loadContent(placement);
     srInSessionFailures=new Set([itemKey(word)]);srInSessionSuccesses=new Set();srLastServedKey.vocab=null;
     const display=()=>({word:document.getElementById('spellingGame').dataset.vocabItem,gloss:document.getElementById('spelling-translation').textContent,image:document.getElementById('spelling-image').dataset.pendingVocab});
     startSpellingGame();const result=display();
     __auditAudioPaths.length=0;playTTS();result.audio=[...__auditAudioPaths];stopPromptAudio();
     startSpellingGame(word);result.resume=display();stopPromptAudio();return result;
   },[word,e.placement]);
   a.equal(g.word,word);a.equal(g.gloss,e.gloss);a.equal(g.image,e.image);
   if(audio)a.ok(g.audio.includes('pu2_u6_p74_assets/audio/'+audio+'.mp3'));
   a.deepEqual(g.resume,{word,gloss:g.gloss,image:g.image});
   console.log('PASS '+book+' '+unit+':'+sourcePage+' -> '+next+' '+word+' (Study, Game, resume)');
 }
 // Identical review keys retain the newest eligible supplying page;
 // advancing never leaks the future lesson's meaning into an older session.
 const collision=await p.evaluate(()=>{
   STUDY_STATE.active=false;
   const results=[];
   for(const [unit,page] of [['5','59'],['6','72'],['7',String(AVAILABLE_CONTENT.PU3[7][0])],['5','59']]){
     selectedClassContent={book:'PU3',unit,page};
     results.push({context:getPracticeItemContext('cut',undefined,'vocab'),gloss:getLocalTranslation('cut',undefined,'vocab')});
   }
   return results;
 });
 a.deepEqual(collision.map(x=>x.context.unit),['5','6','6','5']);
 a.equal(collision[0].gloss,collision[3].gloss);
 a.equal(collision[1].gloss,collision[2].gloss);
 a.notEqual(collision[0].gloss,collision[1].gloss);
 const scope=await p.evaluate(()=>{
   selectedClassContent={book:'PU3',unit:'7',page:String(AVAILABLE_CONTENT.PU3[7][0])};
   STUDY_STATE.active=true;STUDY_STATE.srFinalized=false;STUDY_STATE.previewNote={book:'PU2',unit:'6',page:'74',id:'pu2-u6-p74'};
   return {context:getPracticeItemContext('weather'),translation:getLocalTranslation('weather')};
 });
 a.equal(scope.context.book,'PU2');a.equal(scope.context.page,'74');a.equal(scope.translation,'\u5929\u6c14');
 const aliases=await p.evaluate(()=>['here you are',"She isn't","They aren't","We aren't"].map(x=>AssetCache.audioPath(x)));
 a.deepEqual(aliases,['audio_mp3/Here you are.mp3',"audio_mp3/she isn't.mp3","audio_mp3/they aren't.mp3","audio_mp3/we aren't.mp3"]);
 a.deepEqual(errors,[]);
 console.log('PASS future preview priority, recording aliases, no page errors');
 }finally{await browser?.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
