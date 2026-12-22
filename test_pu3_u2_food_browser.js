'use strict';
const {openPendingPreview}=require('./scripts/quiet-preview-test.cjs');
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'),os=require('node:os');
const {chromium}=require('playwright-core'),{createServer}=require('./scripts/serve-pu3-food-local.cjs');
const qa=path.join(os.tmpdir(),'pu3-food-preview-qa'); fs.mkdirSync(qa,{recursive:true});
const id='pu3-u2-p24-food';
const server=createServer();
let checks=0;
function ok(value,label){assert.ok(value,label);checks++;console.log('PASS: '+label);}
(async()=>{
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 const url='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
  const context=await browser.newContext({viewport:{width:420,height:850}});
  await context.route('**/*',route=>route.request().url().startsWith(url)&&!route.request().url().includes('/models/')?route.continue():route.abort());
  await context.addInitScript(()=>{
   window.__audioChecked=[];
   const old=HTMLMediaElement.prototype.play;
   HTMLMediaElement.prototype.play=function(){
    const promise=old.call(this);
    promise?.then(()=>window.__audioChecked.push({src:this.currentSrc,rate:this.playbackRate,position:this.currentTime}),()=>{});
    return promise;
   };
  });
  const page=await context.newPage();page.setDefaultTimeout(14000); const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url+'/pu3-food-test',{waitUntil:'domcontentloaded'});
  await openPendingPreview(page);
  const fsel='#preview-notes-overlay iframe';
  const frame=page.frameLocator(fsel);
  await frame.locator('.card').first().waitFor();
  const inspect=e=>page.evaluate(e=>document.querySelector('#preview-notes-overlay iframe').contentWindow.eval(e),e);
  ok(await frame.locator('.card').count()===18,'p24 launches the reader with 18 vocabulary cards');
  const square=()=>inspect(`Array.from(document.querySelectorAll("#cards .card img")).every(img=>Math.abs(img.clientWidth-img.clientHeight)<2&&getComputedStyle(img).objectFit==="contain")`);
  ok(await square(),'phone cards contain the full square artwork');
  await page.setViewportSize({width:1280,height:900});
  ok(await square(),'desktop cards contain the full square artwork');
  await page.screenshot({path:path.join(qa,'vocab-desktop.png')});
  await page.setViewportSize({width:420,height:850});
  ok(await inspect("PU3FoodLesson.original.flatMap(s=>s.sentences).length===25 && PU3FoodLesson.breakfast.sentences.length===7"),'25 original cues including the title plus seven official scan cues');
  ok(await frame.locator('.food-venn').count()===1&&await frame.locator('.food-label').count()===1,'one diagram and one label');
  ok(await frame.locator('.food-venn image').count()===14&&await frame.locator('.food-featured .food-selection-ring:visible').count()===4,'14 illustrated choices and one selected ring/check');
  ok(await frame.locator('.food-examples h2').textContent()==='点一点图中的食物，看看它含有哪些宏量营养素。','Chinese instruction matches interaction');
  const profiles=await inspect('PU3FoodLesson.examples');
  const diagramFoods=await inspect('PU3FoodLesson.foods.map(f=>f.name)');
  ok(profiles.length===14 && new Set(profiles.map(x=>x.name)).size===14 &&
     diagramFoods.every(n=>profiles.some(p=>p.name===n)),'unique nutrition profile for all fourteen foods');
  const wanted=new Set();
  for(const name of diagramFoods){
   const food=frame.locator('[data-food='+JSON.stringify(name)+']');
   await food.click();
   const profile=profiles.find(x=>x.name===name);
   assert.equal(await food.getAttribute('aria-current'),'true',name);
   assert.equal(await frame.locator('.food-featured').count(),1,name);
   assert.equal(await frame.locator('.food-label caption button').last().textContent(),name);
   assert.deepEqual(await frame.locator('.food-label tbody td button').allTextContents(),profile.values.flat(),name);
   assert.equal((await frame.locator('.food-caption button').allTextContents()).join(' '),profile.explanation);
   assert.deepEqual((await frame.locator('.food-label tbody tr[class]').evaluateAll(xs=>xs.map(x=>x.className.slice(6)))).sort(),[...profile.highlighted].sort(),name);
   assert.equal(await frame.locator('#nowPlaying').textContent(),name);
   assert.ok(await frame.locator('#food-translation').textContent(),name);
   for(const text of await frame.locator('[data-reader-text]').evaluateAll(xs=>xs.map(x=>x.dataset.readerText)))wanted.add(text);
   await frame.locator('#closePlayer').click();
   assert.equal(await food.getAttribute('aria-current'),'true',name);
  }
  ok(true,'all fourteen phone-width taps switch highlight, values, highlighted rows, explanation, and Reader');
  const keyboardFood=frame.locator('[data-food="Chicken breast"]');
  await keyboardFood.focus();
  await keyboardFood.press('Space');
  ok(await keyboardFood.getAttribute('aria-current')==='true'&&await keyboardFood.evaluate(el=>el===document.activeElement),'keyboard selection retains focus on the original diagram target');
  await frame.locator('#closePlayer').click();
  const tapMap=await inspect('PU3FoodLesson.tapAudio');
  const tapSpecs=Array.from(wanted,text=>[text,tapMap[text]||'']);
  ok(tapSpecs.length>100&&tapSpecs.every(([,file])=>file.endsWith('.mp3')),'every rendered diagram, food, label, amount and caption tap has a local clip');
  for(const [text,file] of tapSpecs){
   const r=await context.request.head(url+'/preview_notes_assets/pu3-u2-food/'+file);
   assert.ok(r.ok()&&Number(r.headers()['content-length']),text);
  }
  ok(true,'all '+tapSpecs.length+' distinct diagram/label/caption clips serve');
  ok(await frame.locator('[data-section=breakfast] [tabindex="0"]').count()===7,'breakfast has seven sentence targets and no added title');
  const val=await inspect(`(()=>{
   const L=PU3FoodLesson, all=[...L.original,L.breakfast], check=(r,w,h)=>r[0]>=0&&r[1]>=0&&r[2]>0&&r[3]>0&&r[0]+r[2]<=w&&r[1]+r[3]<=h;
   return all.every(s=>s.sentences.every(q=>q.hotspots.length&&q.hotspots.every(r=>check(r,...s.dimensions)))&&s.gaps.every(g=>g.every(r=>check(r,...s.dimensions))))
    && L.words[0].search.test("We call them macronutrients.")
 })()`);
  ok(val,'all sentence and gap boxes lie in the correct image and vocabulary matching works');
  const assets=await inspect(`(()=>{
   const l=PU3FoodLesson,s=[...l.original,l.breakfast], files=new Set([...l.words.flatMap(w=>[w.audio,w.image]),...s.flatMap(p=>[l.assets+p.image,...p.sentences.map(q=>q.audio)]),...l.foods.map((_,i)=>l.assets+"art-diagram-"+String(i+1).padStart(2,"0")+".webp")]);
   return Array.from(files);
  })()`);
  const bad=[];
  for(const name of assets){const r=await context.request.head(url+'/'+name);if(r.status()!==200||!Number(r.headers()['content-length']))bad.push(name);}
  ok(!bad.length,'all '+assets.length+' unique image/audio assets serve correctly: '+bad.join(', '));
  async function tapAudio(selector,file){
   await frame.locator(selector).first().click({force:true});
   await page.waitForFunction(name=>document.querySelector('#preview-notes-overlay iframe').contentWindow.__audioChecked.some(a=>a.src.endsWith('/'+name)),file);
  }
  await tapAudio('.card','vocab-01.mp3');
  ok(await frame.locator('#food-translation').innerText()==='宏量营养素','vocab speaks and shows Chinese in bottom Reader');
  await frame.locator('#closePlayer').click();
  for (const [selector,text,zh] of [
      ['.food-venn [data-reader-text="Chicken breast"]','Chicken breast','鸡胸肉'],
      ['.food-venn [data-reader-text="Fats"]','Fats','脂肪'],
      ['.food-label [data-reader-text="31 g"]','31 g','蛋白质：31 克'],
      ['.food-label [data-reader-text="52%"]','52%','蛋白质：百分之52'],
      ['.food-caption [data-reader-text="Chicken breast gives us a lot of protein and only a little fat."]','Chicken breast gives us a lot of protein and only a little fat.','鸡胸肉能提供很多蛋白质，但脂肪很少。']
  ]){
   const file=tapSpecs.find(spec=>spec[0]===text)[1];
   await frame.locator(selector).first().click();
   await page.waitForFunction(name=>document.querySelector('#preview-notes-overlay iframe').contentWindow.__audioChecked.some(a=>a.src.endsWith('/'+name)),file);
   ok(await frame.locator('#food-translation').innerText()===zh,'tap plays correctly and shows Chinese: '+text);
   await frame.locator('#closePlayer').click();
  }
  for (const name of ['Lean white fish','Banana','Sunflower oil','Lentils','Pork belly','Doughnut','Plain full-fat yogurt']) {
   await frame.locator('[data-food='+JSON.stringify(name)+']').click();
   await frame.locator('#closePlayer').click();
   const sentences = frame.locator('.food-caption button');
   for(let i=0;i<await sentences.count();i++) {
    const node=sentences.nth(i), text=await node.textContent();
    await node.click();
    await page.waitForFunction(file=>document.querySelector('#preview-notes-overlay iframe').contentWindow.__audioChecked.some(a=>a.src.endsWith('/'+file)),tapMap[text]);
    assert.equal(await frame.locator('#nowPlaying').textContent(),text);
    assert.ok(await frame.locator('#food-translation').textContent(),text);
    await frame.locator('#closePlayer').click();
   }
   assert.equal(await frame.locator('[data-food='+JSON.stringify(name)+']').getAttribute('aria-current'),'true',name);
  }
  ok(true,'all eight new explanation clips play, show Chinese, and keep the selected food highlighted');
  await tapAudio('[data-sentence=title]','macro-title.mp3');
  ok(await frame.locator('[data-sentence=title].active').count()>=1,'clicking actual article title highlights it and plays the clone');
  await page.screenshot({path:path.join(qa,'title-phone.png')});
  await frame.locator('#closePlayer').click();
  await tapAudio('[data-sentence=breakfast-s01]','breakfast-s01.mp3');
  ok((await frame.locator('[data-sentence=breakfast-s01].active').count())>1,'official sentence wraps and all pieces highlight with one clip');
  await frame.locator('#foodChunks button').nth(1).click();
  await page.waitForFunction(()=>document.querySelector('#preview-notes-overlay iframe').contentWindow.__audioChecked.some(a=>a.src.endsWith('/breakfast-s01.mp3')&&a.position>1));
  ok(true,'official chunk playback seeks to verified second phrase');
  await frame.locator('#replay').click();
  await page.waitForFunction(()=>document.querySelector('#preview-notes-overlay iframe').contentWindow.__audioChecked.filter(a=>a.src.endsWith('/breakfast-s01.mp3')&&a.position<.25).length>=2);
  ok(true,'full-sentence replay resets to the beginning');
  await page.screenshot({path:path.join(qa,'breakfast-phone.png')});
  await frame.locator('#closePlayer').click();
  await frame.locator('.food-example').first().scrollIntoViewIfNeeded();
  await page.screenshot({path:path.join(qa,'diagram-phone.png')});
  await page.setViewportSize({width:1024,height:768});
  await frame.locator('.food-example').first().scrollIntoViewIfNeeded();
  await page.screenshot({path:path.join(qa,'diagram-tablet.png')});
  await frame.locator('#reader-study-start').click();
  await page.waitForFunction(()=>STUDY_STATE.active&&STUDY_STATE.parks);
  const sr=await page.evaluate(()=>JSON.stringify(authActiveUser.srState));
  ok(await page.evaluate(()=>ArticleStudy.active(STUDY_STATE).id==='pu3-u2-p24-food'),'Start Study enters the isolated PU3 article session');
  ok(await page.evaluate(()=>TEACHING_CONTENT.PU3['2']['24'].vocab.length===0&&TEACHING_CONTENT.PU3['2']['24'].sentences.length===0),'p24 lesson words and sentences not copied into regular practice');
  for(let i=0;i<18;i++){
   await page.waitForFunction(()=>!STUDY_STATE.isTransitioning);
   const target=await page.evaluate(()=>currentTTSWord);
   await page.locator('#roundA-container').getByRole('button',{name:target,exact:true}).click();
   if(i<17)await page.waitForFunction(prev=>!STUDY_STATE.isTransitioning&&currentTTSWord!==prev,target);
  }
  const boards=await page.evaluate(()=>[...PU3FoodLesson.original.slice(0,4),PU3FoodLesson.breakfast].map(s=>({answers:s.answers,gaps:s.gaps,image:s.image})));
  ok(boards.length===5&&boards.map(b=>b.answers.length).join(',')==='2,2,4,1,9','5 cloze boards, exactly one answer for each of the 18 vocabulary entries');
  ok(boards[4].gaps.find((a,i)=>boards[4].answers[i].toLowerCase().includes('dip')).length===2,'dip and into are two positioned masks belonging to one answer');
  ok(boards[4].answers.includes('fried doughnuts'),'fried doughnuts keeps the printed plural');
  for(const [i,b] of boards.entries()){
   await page.waitForFunction(n=>STUDY_STATE.currentSentenceIndex===n&&!!document.querySelector('.parks-cloze'),i);
   const scan=page.locator('.good-friend-cloze-page img');
   ok((await scan.getAttribute('src')).endsWith('/'+b.image),'board '+(i+1)+' uses actual printed article image');
   if(i===0){
    for(const v of [...b.answers].reverse())await page.locator('.parks-dock').getByRole('button',{name:v,exact:true}).click();
    await page.locator('.parks-check').click();
    await page.waitForFunction(()=>STUDY_STATE.parks.slots.every(v=>v===null));
   }
   if(i===4)await page.screenshot({path:path.join(qa,'gapfill-breakfast.png')});
   for(const v of b.answers)await page.locator('.parks-dock').getByRole('button',{name:v,exact:true}).click();
   await page.locator('.parks-check').click();
  }
  await page.waitForFunction(()=>document.querySelector('#study-title').textContent.includes('Session Complete'));
  ok(await page.evaluate(()=>authActiveUser.previewNotes['pu3-u2-p24-food']?.version===1),'finishing all five boards records one preview completion');
  ok(await page.evaluate(s=>JSON.stringify(authActiveUser.srState)===s,sr),'completion leaves regular spaced repetition unchanged');
  ok(!errors.length,'no uncaught browser errors: '+errors.join('; '));
  console.log(checks+' checks passed; screenshots: '+qa);
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
