'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const core=require('./api/src/functions/shared/previewNotesCore');
const c=vm.createContext({window:{},console,Math,localStorage:{getItem:()=>null,setItem(){},removeItem(){}},document:{addEventListener(){}},getCurrentSession:()=>0});
for(const f of ['sr_engine.js','teaching_content.js','content_think0.js','translations.js','non_spelling_content.js'])vm.runInContext(fs.readFileSync(f,'utf8'),c);
const tr=vm.runInContext('THINK0_UNIT5_TRANSLATIONS',c);
const available=vm.runInContext('AVAILABLE_CONTENT.Think0[5]',c);
assert.ok(available.includes(51)&&available.includes(52));
const all=vm.runInContext('TEACHING_CONTENT.Think0[5]',c);
const non=c.window.NonSpellingContent;
for(const [p,numWords,numScrambles] of [[51,4,8],[52,6,11]]){
 const noteData=require('./think0_u5_p'+p+'_notes_data');
 assert.equal(noteData.pages.length,4);
 const expectedClips=p===51?34:50;
 assert.equal(Object.keys(noteData.clips).length,expectedClips);
 const seen=new Set();
 for(const poster of noteData.pages){
  assert.ok(fs.statSync(noteData.assetBase+poster.file).size<=450000);
  for(const h of poster.hotspots){
   const [x,y,w,t]=h.rect;assert.ok(x>=0&&y>=0&&w>0&&t>0&&x+w<=poster.width&&y+t<=poster.height,h.clip);
   seen.add(h.clip);const clip=noteData.clips[h.clip];
   assert.ok(clip&&clip.translation&&/[\u3400-\u9fff]/.test(clip.translation),h.clip+' contextual translation');
   assert.ok(fs.statSync(clip.audio).size>500,h.clip+' audio');
  }
 }
 assert.equal(seen.size,expectedClips);
 const d=all[p];assert.equal(d.vocab.length,numWords);assert.equal(d.sentences.length,numScrambles);assert.equal(d.sentencePairs.length,6);
 assert.equal(new Set(d.vocab).size,numWords);
 for(const x of d.vocab)assert.ok(!all[50].vocab.includes(x),'duplicate p50 vocab: '+x);
 for(const w of [...d.vocab,...d.sentences])assert.ok(tr[w]&&/[\u3400-\u9fff]/.test(tr[w]),'Chinese translation: '+w);
 for(const pair of d.sentencePairs)for(const k of ['a','b'])assert.ok(tr[pair[k]],pair[k]);
 assert.equal(new Set(d.sentencePairs.map(x=>x.a)).size,6);assert.equal(new Set(d.sentencePairs.map(x=>x.b)).size,6);
 assert.ok(core.atPage({book:'Think0',unit:'5',page:String(p)}).regularStudyAssignedOnly);
 assert.ok(core.atPage({book:'Think0',unit:'5',page:String(p)}).startRegularStudy);
 // Check exact authored typed pool and randomized same-page previews.
 const pool=non.buildPool('Think0',5,p,{pageOnly:true}).entries.map(e=>e.item);
 assert.equal(pool.filter(x=>x.type==='missing-word').length,6);
 assert.equal(pool.filter(x=>x.type==='find-fix').length,6);
 for(let r=0;r<100;r++){const sample=non.selectPage('Think0',5,p,5); assert.equal(sample.length,5);
  for(const e of sample){assert.equal(e.page,String(p));if(e.type==='sentence-match'){assert.equal(e.pairs.length,3);assert.ok(e.pairs.every(x=>d.sentencePairs.some(y=>JSON.stringify(x)===JSON.stringify(y))));}
  else if(e.type==='sentence-scramble')assert.ok(d.sentences.includes(e.sentence));}}
}
console.log('Think Starter U5 p51 and p52: vocabulary, context translations, independent assignment and 200 same-page study sample checks passed.');
