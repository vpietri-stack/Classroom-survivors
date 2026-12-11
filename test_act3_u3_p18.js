const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),http=require('node:http');
const {chromium}=require('playwright-core');
const root=__dirname;
const vocab=[["playground",[0,4]],["swing",[0,1]],["slide",[0,1]],["seesaw",[0,3]],["jungle gym",[0,3,7]],["doing",[0,2]],["I'm",[0,2]],["I am",[0,2]],["we're",[0,3]],["we are",[0,3]],["playing",[0,4]],["on",[0,1]],["having fun",[0,2,7]]];
const sentences=[["What are you doing?","你（们）在做什么？"],["I'm playing on the swing.","我在荡秋千。"],["I'm playing on the slide.","我在玩滑梯。"],["We're playing on the swings.","我们在荡秋千。"],["We're playing on the seesaw.","我们在玩跷跷板。"],["We're playing on the jungle gym.","我们在攀爬架上玩。"],["I'm having fun!","我玩得很开心！"],["We're having fun!","我们玩得很开心！"]];
const sandbox={TEACHING_CONTENT:{},AVAILABLE_CONTENT:{}};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(root,'content_act3.js'),'utf8'),sandbox);
const fn=(expr)=>vm.runInContext(expr,sandbox);
const evalFor=(expr,val)=>fn(expr+'('+JSON.stringify(val)+')');
const assignment=fn('TEACHING_CONTENT.Act3[3][18]');
assert.deepEqual(Array.from(fn('AVAILABLE_CONTENT.Act3[3]')),['18']);
assert.equal(fn('TEACHING_CONTENT.Act3[3][19]'),undefined);
assert.deepEqual(Array.from(assignment.vocab),vocab.map(x=>x[0]));
assert.deepEqual(Array.from(assignment.sentences),sentences.map(x=>x[0]));
for(const [word,gaps] of vocab){
 assert.deepEqual(Array.from(evalFor('getAct3GapIndices',word)),gaps,word);
 assert.match(fn('ACT3_TRANSLATIONS['+JSON.stringify(word)+']'),/\p{Script=Han}/u);
 assert.ok(fs.statSync(path.join(root,evalFor('getAct3VocabImagePath',word))).size>2000,word);
}
for(const [s,zh] of sentences){
 assert.equal(fn('ACT3_TRANSLATIONS['+JSON.stringify(s)+']'),zh);
 assert.ok(fs.statSync(path.join(root,evalFor('getAct3SentenceAudioPath',s))).size>6000,s);
}
console.log('PASS p18 only, 13 display forms with Chinese, 13 image routes, preset gaps, eight translated audio routes');
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.mp3':'audio/mpeg','.webp':'image/webp'};
const server=http.createServer((req,res)=>{
 try {
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname).replace(/^\/Classroom-survivors-preview/,'');
  const file=path.resolve(root,'.'+pathname);
  if(!file.startsWith(root+path.sep)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
  res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);
 }catch{res.writeHead(404);res.end();}
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let b;
 try{
 b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--mute-audio','--autoplay-policy=no-user-gesture-required']});
 const origin='http://127.0.0.1:'+server.address().port;
 const c=await b.newContext({viewport:{width:414,height:896}});
 await c.route('**/*',route=>{
  const u=new URL(route.request().url());
  if(u.pathname.startsWith('/api/')&&!u.pathname.startsWith('/api/src/'))return route.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:'{"enabled":false,"addedEventIds":[],"duplicateEventIds":[]}'});
  return u.origin===origin&&!/\/(models|lib\/wasm)\//.test(u.pathname)?route.continue():route.abort();
 });
 const p=await c.newPage();
 p.setDefaultTimeout(10000);
 await p.goto(origin+'/Classroom-survivors-preview/index.html');
 await p.waitForFunction(()=>window.Act3Study&&window.StudyRuntime&&typeof initStudyMode==='function');
 const setUser=async p18=>p.evaluate(p18=>{
  const id=p18?'act3_p18_test_student':'act3_p3_test_student';
  setSessionToken('x.'+btoa(JSON.stringify({sub:id}))+'.x');
  saveUserToLocalAndStart({id,role:'student',name:'ACT3 Test',book:'Act3',unit:p18?'3':'1',page:p18?'18':'3',sessionCount:1,srState:{vocab:{},sentences:{},sentencePairs:{}},analytics:[]});
  window.PreviewNotes?.close();
  PreviewNotes.openNote('act3-u3-p18',true);
 },p18);
 const reader=p.frameLocator('#preview-notes-overlay iframe');
 await setUser(false);
 await reader.locator('#reader-study-start').waitFor();
 assert.ok(!(await p.locator('#preview-notes-overlay iframe').getAttribute('src')).includes('study=assignment'),'historical view cannot start an unassigned lesson');
 await reader.locator('#reader-study-start').click();
 await p.locator('#preview-notes-overlay').waitFor({state:'detached'});
 await setUser(true);
 await reader.locator('#reader-study-start').waitFor();
 assert.ok((await p.locator('#preview-notes-overlay iframe').getAttribute('src')).includes('study=assignment'),'assigned page shows Start Study in review too');
 await reader.locator('#reader-study-start').click();
 await p.waitForFunction(()=>STUDY_STATE.active&&STUDY_STATE.previewNote?.id==='act3-u3-p18');
 const state=await p.evaluate(()=>({
  words:STUDY_STATE.words.length,sents:STUDY_STATE.sentences.length,selected:selectedClassContent,study:STUDY_STATE.previewNote
 }));
 assert.equal(state.selected.page,'18');assert.equal(state.study.page,'18');assert.equal(state.words,5);assert.equal(state.sents,5);
 await p.locator('#preview-notes-overlay').waitFor({state:'detached'});
 console.log('PASS Start Study button opens the proper page 18 Study session; other placements stay in review');
 const direct=await c.newPage();
 await direct.goto(origin+'/Classroom-survivors-preview/act3_u3_p18_notes.html');
 await direct.locator('#reader-study-start').waitFor();
 const next=direct.waitForRequest(req=>req.isNavigationRequest()&&new URL(req.url()).searchParams.get('previewStudy')==='act3-u3-p18');
 await direct.locator('#reader-study-start').click();
 await next;await direct.close();
 console.log('PASS direct reader shows the same button and hands off to BanBan');
 await p.evaluate(()=>{window.playTTS=()=>{};});
 const media=await p.evaluate(async ({vocab,sentences})=>{
  const img=(path)=>new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i.naturalWidth);i.onerror=()=>reject(new Error(path));i.src=path;});
  const audio=(path)=>new Promise((resolve,reject)=>{const a=new Audio(path);a.muted=true;a.addEventListener('playing',()=>{a.pause();resolve(a.duration)},{once:true});a.addEventListener('error',()=>reject(new Error(path)),{once:true});a.play().catch(reject);});
  const widths=await Promise.all(vocab.map(([w])=>img(getAct3VocabImagePath(w))));
  STUDY_STATE.sentences=sentences.map(x=>x[0]);
  startRoundE();
  const paths=[];
  for(let i=0;i<sentences.length;i++){
   const [expected,zh]=sentences[i];STUDY_STATE.currentSentenceIndex=i;nextRoundESentence();
   if(currentTTSWord!==expected||document.querySelector('#roundE-translation').textContent!==zh||!document.querySelector('#act3-sentence-audio'))throw new Error(expected);
   paths.push(getAct3SentenceAudioPath(currentTTSWord).split('/').map(encodeURIComponent).join('/'));
  }
  return {widths,durations:await Promise.all(paths.map(audio))};
 },{vocab,sentences});
 assert.equal(media.widths.length,13);assert.ok(media.widths.every(x=>x>290));
 assert.equal(media.durations.length,8);assert.ok(media.durations.every(d=>d>1.15&&d<4));
 console.log('PASS Chrome loads all 13 images and plays eight recordings tied to the translated sentence-scramble prompts');
 }finally{if(b)await b.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
