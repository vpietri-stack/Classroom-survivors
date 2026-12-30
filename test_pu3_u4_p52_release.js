
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');
const read = path => fs.readFileSync(path, 'utf8');

const context = { console, getCurrentSession:()=>0, localStorage: { getItem() { return null; }, setItem() {} } };
context.window = context;
vm.createContext(context);
for (const file of ['sr_engine.js','teaching_content.js','content_pu3.js','non_spelling_content.js']) {
    vm.runInContext(read(file), context, { filename:file });
}
const lesson = require('./api/src/functions/shared/previewNotesCore').atPage({book:'PU3',unit:4,page:52});
assert.equal(lesson.id,'pu3-u4-p52-story');
assert.equal(lesson.wordCount,23);
assert.equal(lesson.exerciseCount,8);

const check = vm.runInContext(`(() => {
    const eligible = getSortedPagesForBook('PU3');
    const index = eligible.findIndex(x=>x.unit==='4' && x.page==='52');
    const before = eligible.slice(0,index), through = eligible.slice(0,index+1);
    const pools = ['vocab','sentences','sentencePairs'].map(type=>[
        buildItemPool(before,type).flatPool.map(x=>x.key).sort(),
        buildItemPool(through,type).flatPool.map(x=>x.key).sort()
    ]);
    return { index,pools, typed:NonSpellingContent.buildPool('PU3',4,52,{pageOnly:true}).entries.length };
})()`,context);
assert.ok(check.index>0);
for (const [before,through] of check.pools) assert.deepEqual(through,before,'page 52 adds nothing to regular study/game pools');
assert.equal(check.typed,0);

const dashboard = new JSDOM(read('teacher_dashboard.html'));
const doc = dashboard.window.document;
const student = { id:'pu3-rama-sita-assignment-fixture' };
let saved, failure;
const admin = { document:doc, Option:dashboard.window.Option,
    currentStudent:student,
    ClassCalendarCore:require('./api/src/functions/shared/classCalendarCore'),
    API_BASE:'/api', apiFetch:async(url,req)=>{
        saved={url,...JSON.parse(req.body)};
        return {ok:true,json:async()=>({student:{}})};
    },
    populateTeacherFilter(){}, populateClassTimeFilter(){}, applyFilters(){}
};
vm.createContext(admin);
vm.runInContext('var AVAILABLE_CONTENT = {}, TEACHING_CONTENT = {};',admin);
const contentScript = doc.querySelector('script[src^="content_pu3.js?"]');
assert.ok(contentScript);
assert.equal(contentScript.getAttribute('src'), new JSDOM(read('index.html')).window.document.getElementById('previous-lessons').content.querySelector('script[src^="content_pu3.js?"]').getAttribute('src'));
vm.runInContext(read(contentScript.getAttribute('src').split('?')[0]),admin);
const script=doc.querySelector('script[src^="admin_dashboard.js"]');
assert.ok(script);
vm.runInContext(read(script.getAttribute('src').split('?')[0]),admin);
admin.showStatus=(_id,msg,error)=>{if(error)failure=msg;};
(async()=>{
    for (const prefix of ['settings','add']) {
        admin.populateBookSelect(prefix+'Book','PU3');
        admin.populateUnitSelect(prefix+'Unit','PU3','4');
        admin.populatePageSelect(prefix+'Page','PU3','4','52');
        const select=doc.getElementById(prefix+'Page');
        assert.equal(select.value,'52');
        assert.ok(!select.selectedOptions[0].disabled);
    }
    await admin.saveStudentSettings();
    assert.equal(failure,undefined);
    assert.equal(doc.getElementById('detailStudentBook').textContent,'PU3 U4 P52');
    assert.equal(saved.url,'/api/updateStudent');
    assert.equal(saved.studentId,student.id);
    assert.deepEqual([saved.fields.book,saved.fields.unit,saved.fields.page],['PU3','4','52']);
    console.log('Page 52 is enabled in both dashboard pickers, saves the correct assignment, and leaves regular Study/game pools unchanged.');
})().catch(e=>{console.error(e);process.exitCode=1;});
