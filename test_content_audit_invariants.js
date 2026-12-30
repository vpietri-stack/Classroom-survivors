'use strict';
// The author registry is the source of truth. Review only active ordinary placements;
// article-only and Phonics/Act3 exercise models intentionally differ.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { test } = require('node:test');
function registry() {
    const scope = vm.createContext({
        console, Math, addEventListener(){},
        document:{addEventListener(){}},
        localStorage:{getItem:()=>null},
        getCurrentSession:()=>0
    });
    scope.window=scope;
    for (const name of ['sr_engine.js','teaching_content.js','phonics_content.js',
        'content_phonics1.js','content_act3.js','content_pu1.js','content_pu2.js','content_pu3.js',
        'content_think0.js','content_think1.js','content_think2.js','content_test.js','non_spelling_content.js']) {
        vm.runInContext(fs.readFileSync(path.join(__dirname,name),'utf8'),scope,{filename:name});
    }
    const [available, content] = vm.runInContext('[AVAILABLE_CONTENT,TEACHING_CONTENT]',scope);
    const rows=[];
    for (const [book,units] of Object.entries(available)){
        if(book.toLowerCase()==='test') continue;
        for(const [unit,pages] of Object.entries(units)) for(const page of pages)
            rows.push({book,unit,page:String(page),data:content[book]?.[unit]?.[page]});
    }
    return {rows, scope};
}
const norm = t => String(t ?? '').trim().toLowerCase().replace(/\s+/g,' ');
test('all active Missing Word boards can actually be completed and retain consistent hints',()=>{
    const {rows,scope}=registry();
    const failures=[],keys=new Set();
    let checked=0;
    for(const p of rows){
        for(const exercise of p.data?.nonSpellingExercises||[]){
            if(exercise.type!=='missing-word')continue;
            const key=scope.NonSpellingContent.typedKey(exercise,p);
            if(keys.has(key))continue;
            keys.add(key);
            ++checked;
            const answers=exercise.answers||[];
            const blanks=(exercise.sentences||[]).join(' ').split('___').length-1;
            if(blanks!==answers.length)failures.push([key,'blank count',blanks,answers.length]);
            answers.forEach((a,i)=>{
                const pre=exercise.prefixes?.[i]||'',post=exercise.suffixes?.[i]||'';
                const fixed=exercise.givenPositions?.[i]||[];
                if(!a.startsWith(pre)||!a.endsWith(post)||fixed.some(n=>n<0||n>=a.length)||
                     a.length<=pre.length+post.length+fixed.length)
                    failures.push([key,'impossible hint',a,pre,post,fixed]);
            });
        }
    }
    assert.ok(checked>=700,'Unexpected loss in active Missing Word inventory');
    assert.deepEqual(failures,[],'Impossible or corrupt answer hints must be corrected, not accepted as a valid blank');
    console.log(checked,'active Missing Word identity checks across',rows.length,'published placements');
});
test('obviously identical Sentence Match prompts must not have different answer text within one page',()=>{
    const {rows}=registry();
    const failures=[];
    let pairCount=0;
    for(const p of rows){
        const prompts = new Map();
        for(const pair of p.data?.sentencePairs||[]){
            ++pairCount;
            const a=norm(pair.a),b=norm(pair.b);
            if(!prompts.has(a))prompts.set(a,new Set());
            prompts.get(a).add(b);
        }
        for(const [a,answers] of prompts)if(answers.size>1)
            failures.push([p.book,p.unit,p.page,a,[...answers]]);
    }
    assert.ok(pairCount>=1750,'Unexpected loss of matching content');
    assert.deepEqual(failures,[],'An identical prompt must not draw two different answers from the same page, even on different boards');
    console.log(pairCount,'authored matching pairs checked');
});