'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
let writes = [];
const s = { console, Math, localStorage:{setItem(){},getItem(){return null},removeItem(){}},
    API_BASE:'', apiFetch:(_url, options)=>{writes.push(JSON.parse(options.body)); return Promise.resolve({ok:true});},
    saveActiveUserToCache(){}, getCurrentSession:()=>10 };
s.window=s; vm.createContext(s);
const ev=q=>vm.runInContext(q,s);
for(const f of ['sr_engine.js','teaching_content.js','content_pu3.js','content_pu1.js','non_spelling_content.js'])
    vm.runInContext(fs.readFileSync(f,'utf8'),s,{filename:f});
const src=fs.readFileSync('frontend_auth.js','utf8');
vm.runInContext(src.slice(src.indexOf('function checkAndAdvancePageIfAllOnCooldown()'),src.indexOf('function reapplyPendingPageAdvance()')),s);
ev("authActiveUser={id:'fixture',book:'PU3',unit:'9',page:'107',sessionCount:10,srState:{vocab:{},sentences:{},sentencePairs:{}}}");
const snapshot=ev("getSortedPagesForBook('PU3').slice(0,getSortedPagesForBook('PU3').findIndex(p=>p.unit==='9'&&p.page==='107')+1)");
const vocab=ev("buildItemPool(getSortedPagesForBook('PU3').slice(0,getSortedPagesForBook('PU3').findIndex(p=>p.unit==='9'&&p.page==='107')+1),'vocab').flatPool");
const scrambles=ev("buildItemPool(getSortedPagesForBook('PU3').slice(0,getSortedPagesForBook('PU3').findIndex(p=>p.unit==='9'&&p.page==='107')+1),'sentences').flatPool");
const matches=ev("buildItemPool(getSortedPagesForBook('PU3').slice(0,getSortedPagesForBook('PU3').findIndex(p=>p.unit==='9'&&p.page==='107')+1),'sentencePairs').flatPool");
const typed=s.NonSpellingContent.typedSentenceKeys(snapshot);
assert.ok(typed.some(k=>k.includes('missing-word'))&&typed.some(k=>k.includes('find-fix')));
const cool={dueAfterSession:20,lastResult:'success'};
const records=keys=>Object.fromEntries(keys.map(k=>[k,cool]));
const allSent=records([...scrambles.map(e=>e.key),...typed]);
const allPairs=records(matches.map(e=>e.key));
function run(sentences,sentencePairs,vocabState={},advance=false) {
  s.authActiveUser={id:'fixture',book:'PU3',unit:'9',page:'107',sessionCount:10,srState:{vocab:vocabState,sentences,sentencePairs}};
  writes=[];
  assert.equal(s.checkAndAdvancePageIfAllOnCooldown(),advance);
  assert.equal(writes.length,advance?1:0);
  if(!advance)assert.equal(s.authActiveUser.page,'107');else assert.notEqual(s.authActiveUser.page,'107');
}
run(records(scrambles.map(e=>e.key)),allPairs);
for(const type of ['missing-word','find-fix']){
  const key=typed.find(k=>k.includes(type)), pending={...allSent};delete pending[key];
  run(pending,allPairs);
  pending[key]={dueAfterSession:10,lastResult:'failure'};run(pending,allPairs);
}
const onePair={...allPairs};delete onePair[matches[0].key];
run(allSent,onePair);
run({},allPairs);
run(allSent,allPairs,{},true);
run({}, {}, records(vocab.map(e=>e.key)),true);
// Every selected three-pair board remains on its authored page; due pair + cooldown partners.
const page111=ev("TEACHING_CONTENT.PU3['9']['111'].sentencePairs");
const dueKey=s.itemKey(page111[0]);
s.authActiveUser={id:'fixture',book:'PU3',unit:'9',page:'111',sessionCount:10,srState:{vocab:{},sentences:{},sentencePairs:{...allPairs}}};
const cumulative=s.NonSpellingContent.buildPool('PU3','9','111');
for(const board of cumulative.entries.filter(e=>e.item.type==='sentence-match')){
  const pool=ev("TEACHING_CONTENT["+JSON.stringify(board.item.book)+"]["+JSON.stringify(board.item.unit)+"]["+JSON.stringify(board.item.page)+"].sentencePairs");
  assert.ok(board.item.pairs.every(pair=>pool.some(candidate=>s.itemKey(candidate)===s.itemKey(pair))));
}
const state=s.authActiveUser.srState;
for(const pair of page111)state.sentencePairs[s.itemKey(pair)]=cool;
state.sentencePairs[dueKey]={dueAfterSession:10,lastResult:'failure'};
const boards=s.NonSpellingContent.buildPool('PU3','9','111',{pageOnly:true}).entries.filter(e=>e.item.type==='sentence-match');
const board=boards.find(e=>e.item.pairs.some(pair=>s.itemKey(pair)===dueKey));
assert.ok(board);assert.equal(board.item.pairs.length,3);
assert.ok(board.item.pairs.every(pair=>page111.some(p=>s.itemKey(p)===s.itemKey(pair))));
console.log('Combined sentence cooldown, independent vocab trigger, same-page three-pair board and due-pair top-up passed.');
