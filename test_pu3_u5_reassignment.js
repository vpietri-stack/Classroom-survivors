'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const c={TEACHING_CONTENT:{},AVAILABLE_CONTENT:{},authActiveUser:null,selectedClassContent:null};
c.window=c;vm.createContext(c);
for(const f of ['sr_engine.js','content_pu3.js','translations.js','non_spelling_content.js']){
 vm.runInContext(fs.readFileSync(f,'utf8'),c,{filename:f});
}
const unit=c.TEACHING_CONTENT.PU3['5'];
const specs={57:[27,13,8,3,4],59:[10,14,13,4,6],60:[13,18,3,7,7],62:[6,0,0,2,3]};
a.deepEqual([...c.AVAILABLE_CONTENT.PU3['5']],[57,59,60,62]);
a.deepEqual(Object.keys(unit),Object.keys(specs));
const words={'heavy':'重','light (weight)':'轻','flexible':'弯曲','rigid':'不易弯曲','rough':'粗糙','smooth':'光滑'};
const translates=vm.runInContext('LOCAL_TRANSLATIONS',c);
for(const [p,d] of Object.entries(unit)){
 const missing=d.nonSpellingExercises.filter(x=>x.type==='missing-word'),fix=d.nonSpellingExercises.filter(x=>x.type==='find-fix');
 a.deepEqual([d.vocab.length,d.sentences.length,d.sentencePairs.length,missing.length,fix.length],specs[p],p);
 for(const x of [...missing,...fix]){
   const old=Number(p)>=60?'66':p;
   a.equal(c.NonSpellingContent.typedKey(x,{book:'PU3',unit:'5',page:p}),['non-spelling',x.type,'pu3','5',old,x.id.toLowerCase()].join(':'));
 }
}
a.deepEqual([...unit['62'].vocab],Object.keys(words));a.ok(unit['57'].vocab.includes('light'));a.ok(!unit['57'].vocab.includes('light (weight)'));
a.ok(unit['59'].sentences.includes('What is the new tree made of?'));
a.ok(translates['What is the new tree made of?']);
a.ok(!unit['60'].vocab.includes('rubber')&&!unit['60'].vocab.includes('made of'));
a.ok(translates.light.includes('浅'));
for(const [word,zh] of Object.entries(words)){
 a.ok(translates[word].includes(zh),word);
 const file='images/vocab/'+word.replaceAll(' ','-')+'.png';
 const image=fs.readFileSync(file);a.equal(image.subarray(1,4).toString(),'PNG');a.ok(image.length<100000);
}

const hint={textContent:'',classList:new Set(['hidden'])};
hint.classList.remove=hint.classList.delete;
c.document={getElementById:()=>hint};
const lookup=fs.readFileSync('game.js','utf8');
vm.runInContext(lookup.slice(0,lookup.indexOf('function showVocabImage(')),c);
c.selectedClassContent={book:'PU3',unit:'5'};
for(const [pageId,d] of Object.entries(unit)){
 c.selectedClassContent.page=pageId;
 for(const item of [...d.vocab,...d.sentences]){
   c.showTranslation('hint',item);
   a.match(hint.textContent,/\p{Script=Han}/u,'PU3 U5 P'+pageId+': '+item);
   a.ok(!hint.classList.has('hidden'),item);
 }
}
for(const [word,zh] of Object.entries({"rubber":"橡胶","glass":"玻璃","card":"硬卡纸","can - could":"能／可以；可以（用于提建议）","prop":"道具","design":"设计"})){
 c.showTranslation('hint',word);a.equal(hint.textContent,zh,word);
}
c.selectedClassContent={book:'PU2',unit:'9'};
for(const word of ['glass','card','rubber']){
 c.showTranslation('hint',word);a.equal(hint.textContent,translates[word],word);
}
c.showTranslation('hint','not in the curriculum');a.equal(hint.textContent,'');a.ok(hint.classList.has('hidden'));
const note=require('./api/src/functions/shared/previewNotesCore').catalog.find(x=>x.id==='pu3-u5-p58');a.ok(note?.libraryOnly);
console.log('161 entries across 4 Unit 5 assignment keys; six PNGs and contextual clues; all typed review keys preserved; P58 still library-only.');
