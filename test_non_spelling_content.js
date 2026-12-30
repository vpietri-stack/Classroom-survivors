'use strict';
const assert = require('assert/strict');
const fs = require('fs');
const vm = require('vm');
let seed = 93417;
const randomMath = Object.create(Math);
randomMath.random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const sandbox = {
    console, Math: randomMath, API_BASE_URL: '', document: { addEventListener() {} },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, getCurrentSession: () => 5
};
sandbox.window = sandbox;
vm.createContext(sandbox);
for (const file of ['sr_engine.js', 'teaching_content.js', 'content_pu1.js', 'content_pu2.js', 'content_pu3.js', 'content_think0.js', 'content_think1.js', 'content_think2.js']) {
    vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox);
}
const vocabSnapshot = () => vm.runInContext("JSON.stringify(Object.fromEntries(Object.entries(TEACHING_CONTENT).map(([b,us]) => [b,Object.fromEntries(Object.entries(us).map(([u,ps]) => [u,Object.fromEntries(Object.entries(ps).map(([p,c]) => [p,c.vocab]))]))])))", sandbox);
const before = vocabSnapshot();
vm.runInContext(fs.readFileSync('non_spelling_content.js', 'utf8'), sandbox);
const content = sandbox.NonSpellingContent;
assert.equal(vocabSnapshot(), before, 'normalization never changes vocabulary');
assert.equal(content.buildPool('PU3', 9, 107).entries.some(e => e.item.page === '109'), false, 'page 109 exercises never leak into earlier pages');
assert.equal(content.buildPool('PU3', 9, 109).entries.filter(e => e.item.id && e.item.page === '109').length, 14, 'six missing-word and eight fix items belong to PU3 p109');
const unit1 = content.buildPool('PU3', 1, 16).entries.filter(e => e.item.id).map(e => e.item);
const unit1Page7 = unit1.filter(e => e.page === '7');
const unit1Page9 = unit1.filter(e => e.page === '9');
const unit1Page11 = unit1.filter(e => e.page === '11');
const unit1Page14 = unit1.filter(e => e.page === '14');
assert.equal(unit1Page7.filter(e => e.type === 'missing-word').length, 2, 'two approved Unit 1 missing boards belong to page 7');
assert.equal(unit1Page7.filter(e => e.type === 'find-fix').length, 2, 'two approved Unit 1 fixes belong to page 7');
assert.equal(unit1Page9.filter(e => e.type === 'missing-word').length, 6, 'six approved Unit 1 missing boards belong to page 9');
assert.equal(unit1Page9.filter(e => e.type === 'find-fix').length, 7, 'seven approved Unit 1 fixes belong to page 9');
assert.equal(unit1Page11.filter(e => e.type === 'missing-word').length, 11, 'eleven approved Unit 1 missing boards belong to page 11');
assert.equal(unit1Page11.filter(e => e.type === 'find-fix').length, 12, 'twelve approved Unit 1 fixes belong to page 11');
assert.equal(unit1Page14.filter(e => e.type === 'missing-word').length, 1, 'one approved Unit 1 missing board belongs to page 14');
assert.equal(unit1Page14.filter(e => e.type === 'find-fix').length, 1, 'one approved Unit 1 fix belongs to page 14');
assert.ok(unit1.every(e => e.unit === '1' && ['7', '9', '11', '14'].includes(e.page)), 'Unit 1 authored items have the exact approved placement');
assert.ok(unit1.every(e => e.key.includes(':pu3:1:16:')), 'redistributed Unit 1 exercises preserve page 16 SR keys');
assert.equal(new Set(unit1.map(e => e.key)).size, 42, 'reused page-local M/F IDs retain distinct SR keys');
assert.equal(content.buildPool('PU3', 1, 7).entries.some(e => e.item.unit === '1' && Number(e.item.page) > 7), false, 'Unit 1 page 7 never leaks later Unit 1 pages');
assert.equal(content.buildPool('PU3', 1, 9).entries.some(e => e.item.unit === '1' && Number(e.item.page) > 9), false, 'Unit 1 page 9 never leaks later Unit 1 pages');
assert.equal(content.buildPool('PU3', 0, 5).entries.some(e => e.item.id), false, 'Unit 1 content never appears before Unit 1');
const unit2 = content.buildPool('PU3', 2, 28).entries.filter(e => e.item.id && e.item.unit === '2').map(e => e.item);
const unit2Page19 = unit2.filter(e => e.page === '19');
const unit2Page21 = unit2.filter(e => e.page === '21');
const unit2Page23 = unit2.filter(e => e.page === '23');
assert.equal(unit2Page19.filter(e => e.type === 'missing-word').length, 8, 'eight approved Unit 2 missing boards belong to page 19');
assert.equal(unit2Page19.filter(e => e.type === 'find-fix').length, 10, 'ten approved Unit 2 fixes belong to page 19');
assert.equal(unit2Page21.filter(e => e.type === 'missing-word').length, 6, 'six approved Unit 2 missing boards belong to page 21');
assert.equal(unit2Page21.filter(e => e.type === 'find-fix').length, 6, 'six approved Unit 2 fixes belong to page 21');
assert.equal(unit2Page23.filter(e => e.type === 'missing-word').length, 10, 'ten approved Unit 2 missing boards belong to page 23');
assert.equal(unit2Page23.filter(e => e.type === 'find-fix').length, 14, 'fourteen approved Unit 2 fixes belong to page 23');
assert.ok(unit2.every(e => ['19', '21', '23'].includes(e.page)), 'Unit 2 authored content stays under its assigned page');
assert.ok(unit2.filter(e => ['21', '23'].includes(e.page)).every(e => e.key.includes(':pu3:2:28:')), 'moved Unit 2 exercises preserve page 28 SR keys');
assert.equal(new Set([...unit1, ...unit2].map(e => e.key)).size, 96, 'Unit 1 and Unit 2 retain distinct SR keys');
assert.equal(unit2Page21.find(e => e.id === 'M2').sentences[1], 'These are the pancakes ___ we ate.', 'M2 retains the approved pancakes replacement');
assert.equal(unit2Page23.find(e => e.id === 'F9').sentence, "He's the teacher who teaches me English last year.");
assert.equal(unit2Page23.find(e => e.id === 'F11').sentence, 'This is the tree house which they build last summer.');
const unit3 = content.buildPool('PU3', 3, 36).entries.filter(e => e.item.id && e.item.unit === '3').map(e => e.item);
assert.equal(unit3.filter(e => e.type === 'missing-word').length, 22, 'Unit 3 has the approved 22 missing boards');
const fixes3 = unit3.filter(e => e.type === 'find-fix');
assert.equal(fixes3.length, 27, 'Unit 3 has the approved 27 distinct fixes');
assert.equal(new Set(fixes3.map(e => e.sentence)).size, 27, 'no duplicate fix sentences');
assert.ok(!fixes3.some(e => e.id === 'F27'), 'F27 duplicate remains excluded');
assert.ok(!fixes3.find(e => e.id === 'F28').sentence.includes('but'), 'F28 omits the rejected conjunction');
assert.equal(unit3.find(e => e.id === 'M22').answers.length, 4, 'M22 retains four blanks');
assert.equal(new Set([...unit1, ...unit2, ...unit3].map(e => e.key)).size, 145, 'all three units retain scoped SR keys');
assert.ok(unit3.every(e => ['31','33','35','36'].includes(e.page)), 'Unit 3 belongs to its textbook lesson groups');
const unit4 = content.buildPool('PU3', 4, 54).entries.filter(e => e.item.id && e.item.unit === '4').map(e => e.item);
assert.equal(unit4.filter(e => e.answers).length, 21, 'Unit 4 has 21 approved missing boards');
assert.equal(unit4.filter(e => e.answer).length, 25, 'Unit 4 has 25 approved fixes');
for (const [page, missing, fixes] of [['45', 5, 5], ['47', 2, 8], ['48', 14, 12], ['54', 0, 0]]) {
    assert.equal(unit4.filter(e => e.page === page && e.answers).length, missing, page + ' missing boards');
    assert.equal(unit4.filter(e => e.page === page && e.answer).length, fixes, page + ' fix boards');
    assert.ok(!content.buildPool('PU3', 4, page).entries.some(e => e.item.unit === '4' && Number(e.item.page) > Number(page)), 'later boards stay out of earlier pages');
}
for (const b of unit4.filter(e => e.page !== '45')) assert.equal(b.key, 'non-spelling:'+b.type+':pu3:4:54:'+b.id.toLowerCase());
const byBoard = id => unit4.find(b => b.page === '48' && b.id === id);
assert.deepEqual(Array.from(byBoard('M16').answers), ['as', 'than']);
assert.equal(byBoard('F10').answer, 'quickly');
assert.equal(byBoard('F15').answer, 'faster');
assert.equal(unit4.filter(e => e.prefixes).length, 18, 'only the 18 requested boards prefill letters');
for (const item of unit4.filter(e => e.prefixes)) assert.deepEqual(item.prefixes, item.answers.map(a => a[0]));
assert.equal(unit4.find(e => e.id === 'F14').wrongWord, 'then', 'F14 avoids the ambiguous as repair');
assert.equal(new Set([...unit1, ...unit2, ...unit3, ...unit4].map(e => e.key)).size, 191, 'four units retain scoped keys');
assert.equal(content.buildPool('PU3', 3, 36).entries.some(e => e.item.unit === '4'), false, 'Unit 4 cannot appear early');
const unit5 = content.buildPool('PU3', 5, 62).entries.filter(e => e.item.id && e.item.unit === '5').map(e => e.item);
assert.equal(unit5.filter(e => e.answers).length, 16, 'Unit 5 has 16 approved missing boards');
assert.equal(unit5.filter(e => e.answer).length, 20, 'Unit 5 has 20 approved fixes');
for (const [page, missing, fixes] of [['57', 3, 4], ['59', 4, 6], ['60', 7, 7], ['62', 2, 3]]) {
    assert.equal(unit5.filter(e => e.page === page && e.answers).length, missing, page + ' missing count');
    assert.equal(unit5.filter(e => e.page === page && e.answer).length, fixes, page + ' fix count');
    assert.ok(!content.buildPool('PU3', 5, page).entries.some(e => e.item.unit === '5' && Number(e.item.page) > Number(page)), 'later Unit 5 pages never appear early');
}
assert.equal(unit5.filter(e => e.prefixes).length, 13, 'Unit 5 preserves the approved initial hints');
assert.ok(unit5.filter(e => ['60','62'].includes(e.page)).every(e => e.key.includes(':pu3:5:66:')), 'moved Unit 5 boards keep their original review keys');
assert.equal(content.buildPool('PU3', 5, 66, {pageOnly:true}).entries.length, 0, 'no direct content remains on retired P66');
assert.equal(new Set(unit5.filter(e => e.answer).map(e => e.sentence)).size, 20, 'no duplicate Unit 5 fixes');
assert.equal(new Set([...unit1, ...unit2, ...unit3, ...unit4, ...unit5].map(e => e.key)).size, 227, 'all approved boards retain scoped keys');
assert.ok(!content.buildPool('PU3', 4, 54).entries.some(e => e.item.unit === '5'), 'Unit 5 stays out of Unit 4');
const unit6 = content.buildPool('PU3', 6, 72).entries.filter(e => e.item.id && e.item.unit === '6').map(e => e.item);
assert.equal(unit6.filter(e => e.answers).length, 26, 'Unit 6 has 26 approved missing boards');
assert.equal(unit6.filter(e => e.answer).length, 34, 'Unit 6 has 34 approved fixes');
for (const [page, missing, fixes] of [['69', 6, 6], ['71', 4, 7], ['72', 16, 21]]) {
    assert.equal(unit6.filter(e => e.page === page && e.answers).length, missing, page + ' missing count');
    assert.equal(unit6.filter(e => e.page === page && e.answer).length, fixes, page + ' fix count');
    assert.ok(!content.buildPool('PU3', 6, page).entries.some(e => e.item.unit === '6' && Number(e.item.page) > Number(page)), 'later Unit 6 pages never appear early');
}
assert.equal(unit6.find(e => e.id === 'F20').page, '71');
assert.equal(unit6.find(e => e.id === 'F20').key, 'non-spelling:find-fix:pu3:6:73:f20');
assert.ok(unit6.filter(e => e.page === '72').every(e => e.key.split(':')[4] === '73'), 'P72–73 preserves old P73 review keys');
assert.equal(unit6.filter(e => e.prefixes).length, 22, 'Unit 6 preserves initial hints');
assert.equal(unit6.find(e => e.id === 'M11').sentences[0], 'You should ___ the guitar every day to get good.');
assert.ok(unit6.find(e => e.id === 'M21').sentences[0].includes('password'), 'wifi uses familiar password context');
assert.ok(unit6.find(e => e.id === 'M25').sentences.join(' ').includes('CTRL + V'), 'copy/paste retains the approved shortcuts');
for (const [id, wrong, answer] of [['F23','dictionary','laptop'],['F25','glues','apps'],['F26','in','on'],['F27','hifi','wifi'],['F30','bin','dictionary']]) {
    const item = unit6.find(e => e.id === id); assert.equal(item.wrongWord, wrong); assert.equal(item.answer, answer);
}
assert.equal(new Set([...unit1, ...unit2, ...unit3, ...unit4, ...unit5, ...unit6].map(e => e.key)).size, 287, 'all approved boards retain scoped keys');
assert.ok(!content.buildPool('PU3', 5, 62).entries.some(e => e.item.unit === '6'), 'Unit 6 stays out of Unit 5');
const unit7 = content.buildPool('PU3', 7, 86).entries.filter(e => e.item.id && e.item.unit === '7').map(e => e.item);
assert.equal(unit7.filter(e => e.answers).length, 26, 'Unit 7 has 26 approved missing boards');
assert.equal(unit7.filter(e => e.answer).length, 32, 'Unit 7 has 32 approved fixes');
assert.equal(content.buildPool('PU3', 7, 87, {pageOnly:true}).entries.length, 0, 'retired p87 has no new direct assignments');
assert.ok(unit7.filter(e=>e.page==='86').every(e=>e.key.split(':')[4]==='87'), 'all moved p86 boards preserve historical p87 review keys');
for (const [page, missing, fixes] of [['83', 5, 10], ['85', 10, 12], ['86', 11, 10]]) {
    assert.equal(unit7.filter(e => e.page === page && e.answers).length, missing, page + ' missing count');
    assert.equal(unit7.filter(e => e.page === page && e.answer).length, fixes, page + ' fix count');
    assert.ok(!content.buildPool('PU3', 7, page).entries.some(e => e.item.unit === '7' && Number(e.item.page) > Number(page)), 'later Unit 7 pages never appear early');
}
assert.equal(unit7.filter(e => e.prefixes).length, 15, 'Unit 7 preserves the approved initial hints');
assert.deepEqual(Array.from(unit7.find(e => e.id === 'M5').prefixes), ['a', ''], 'M5 prefills only its first blank');
for (const id of ['M23','M24','M25','M26']) {
    const item = unit7.find(e => e.id === id); assert.equal(item.page, '85'); assert.equal(item.prefixes, undefined);
    assert.deepEqual(Array.from(item.answers).sort(), ['if', 'when'], 'connector boards retain both unhinted words');
}
for (const [id, wrong, answer] of [['F29','when','if'],['F30','if','when'],['F31','if','when'],['F32','when','if']]) {
    const item = unit7.find(e => e.id === id); assert.equal(item.wrongWord, wrong); assert.equal(item.answer, answer);
}
assert.equal(new Set([...unit1, ...unit2, ...unit3, ...unit4, ...unit5, ...unit6, ...unit7].map(e => e.key)).size, 345, 'all approved boards retain scoped keys');
assert.equal(new Set(unit7.filter(e => e.answer).map(e => e.sentence)).size, 32, 'no duplicate Unit 7 fixes');
assert.ok(!content.buildPool('PU3', 6, 72).entries.some(e => e.item.unit === '7'), 'Unit 7 stays out of Unit 6');
const unit8 = content.buildPool('PU3', 8, 99).entries.filter(e => e.item.id && e.item.unit === '8').map(e => e.item);
assert.equal(unit8.filter(e => e.answers).length, 23, 'Unit 8 has 23 approved missing boards');
assert.equal(unit8.filter(e => e.answer).length, 32, 'Unit 8 has 32 approved fixes');
assert.equal(unit8.filter(e => String(e.srPage) === '98' && e.answers).length, 6, 'page 98 missing boards retain their SR page in page 99');
assert.equal(unit8.filter(e => String(e.srPage) === '98' && e.answer).length, 10, 'page 98 fix boards retain their SR page in page 99');
for (const [page, missing, fixes] of [['95', 4, 4], ['97', 8, 10], ['98', 0, 0], ['99', 11, 18]]) {
    assert.equal(unit8.filter(e => e.page === page && e.answers).length, missing, page + ' missing count');
    assert.equal(unit8.filter(e => e.page === page && e.answer).length, fixes, page + ' fix count');
    assert.ok(!content.buildPool('PU3', 8, page).entries.some(e => e.item.unit === '8' && Number(e.item.page) > Number(page)), 'later Unit 8 pages never appear early');
}
assert.equal(unit8.filter(e => e.prefixes).length, 17, 'Unit 8 preserves approved initial hints');
assert.ok(!unit8.some(e => e.id === 'M10'), 'rejected umbrella/rain board is omitted');
assert.deepEqual(Array.from(unit8.find(e => e.id === 'M5').answers), ["'m", "'s"]);
assert.deepEqual(Array.from(unit8.find(e => e.id === 'M6').answers), ["'re", "'s"]);
assert.ok(unit8.find(e => e.id === 'M5').sentences[0].startsWith('I___'), 'contraction slot attaches to its pronoun');
assert.deepEqual(Array.from(unit8.find(e => e.id === 'M15').sentences), ['We go to the ___', 'to get ___.']);
const postBoard = unit8.find(e => e.id === 'M16');
assert.deepEqual(Array.from(postBoard.sentences), ['We buy ___ at the ___ ___.']);
assert.deepEqual(Array.from(postBoard.answers), ['stamps', 'post', 'office']);
assert.equal(new Set([...unit1, ...unit2, ...unit3, ...unit4, ...unit5, ...unit6, ...unit7, ...unit8].map(e => e.key)).size, 400, 'all approved boards retain scoped keys');
assert.equal(new Set(unit8.filter(e => e.answer).map(e => e.sentence)).size, 32, 'no duplicate Unit 8 fixes');
assert.ok(!content.buildPool('PU3', 7, 86).entries.some(e => e.item.unit === '8'), 'Unit 8 stays out of Unit 7');
assert.ok(!unit1.some(e => ['M6', 'M9', 'M10', 'F9', 'F10'].includes(e.id)), 'rejected boards remain excluded');
// Unit 9 additions retain page 109's original six M/eight F catalog.
const unit9 = content.buildPool('PU3', 9, 111).entries.filter(e => e.item.id && e.item.unit === '9' && e.item.page !== '109').map(e => e.item);
assert.equal(unit9.length, 60);
assert.equal(new Set([...unit1, ...unit2, ...unit3, ...unit4, ...unit5, ...unit6, ...unit7, ...unit8, ...unit9].map(e => e.key)).size, 460);
vm.runInContext(fs.readFileSync('translations.js', 'utf8'), sandbox);
const translations = vm.runInContext('LOCAL_TRANSLATIONS', sandbox);
assert.equal(translations.over, '越过；结束了', 'approved shared entry covers both meanings');
assert.deepEqual(Array.from(vm.runInContext('AVAILABLE_CONTENT.PU3[9]', sandbox)), [107, 109, 110, 111, 112, 114]);
for (const [page, missing, fix, vocab, scrambles, pairs] of [[107, 8, 10, null, null, null], [110, 8, 12, 17, 10, 8], [111, 8, 14, 14, 12, 7]]) {
    const data = vm.runInContext('TEACHING_CONTENT.PU3[9][' + page + ']', sandbox);
    assert.equal(data.nonSpellingExercises.filter(e => e.type === 'missing-word').length, missing);
    assert.equal(data.nonSpellingExercises.filter(e => e.type === 'find-fix').length, fix);
    assert.equal(new Set(data.nonSpellingExercises.filter(e => e.type === 'find-fix').map(e => e.sentence)).size, fix);
    if (vocab !== null) {
        assert.equal(data.vocab.length, vocab);
        assert.equal(data.sentences.length, scrambles);
        assert.equal(data.sentencePairs.length, pairs);
        for (const text of [...data.vocab, ...data.sentences]) assert.match(translations[text] || '', /[\u4e00-\u9fff]/u, 'exact translation exists: ' + text);
    }
    for (const item of data.nonSpellingExercises.filter(e => e.answers)) assert.deepEqual(Array.from(item.prefixes), Array.from(item.answers, a => a[0]), 'approved first-letter hints retained');
}
const newYear = unit9.find(e => e.page === '107' && e.id === 'M5');
assert.equal(newYear.sentences.length, 1);
assert.deepEqual(Array.from(newYear.answers), ['special', 'excellent']);
assert.equal(unit9.find(e => e.page === '107' && e.id === 'F5').sentence, 'This poopoo soup tastes amazing.');
assert.equal(unit9.find(e => e.page === '110' && e.id === 'M4').sentences[0], 'We sent a ___ to Grandma from our holiday.');
assert.equal(unit9.find(e => e.page === '110' && e.id === 'F6').sentence, 'I pack my holiday clothes in my postcard.');
assert.ok(!content.buildPool('PU3', 9, 109).entries.some(e => Number(e.item.page) > 109), 'new holiday/feelings pages do not leak into page 109');
for (let i = 0; i < 50; i++) {
    const round = content.select('PU3', 9, 111, 5);
    assert.equal(round.length, 5);
    assert.ok(new Set(round.map(e => e.type)).size >= 3);
}
// PU2 Unit 1 uses its existing page progression and the exact approved exclusions.
const pu2Unit1 = content.buildPool('PU2', 1, 16).entries.filter(e => e.item.id && e.item.unit === '1').map(e => e.item);
assert.equal(pu2Unit1.filter(e => e.answers).length, 22);
assert.equal(pu2Unit1.filter(e => e.answer).length, 24);
assert.equal(new Set(pu2Unit1.map(e => e.key)).size, 46, 'PU2 keys stay distinct from PU3 and each other');
for (const [page, missing, fix] of [[7,5,5],[9,6,7],[10,7,8],[16,4,4]]) {
    const items = pu2Unit1.filter(e => e.page === String(page));
    assert.equal(items.filter(e => e.answers).length, missing);
    assert.equal(items.filter(e => e.answer).length, fix);
    const pool = content.buildPool('PU2', 1, page);
    assert.ok(!pool.entries.some(e => Number(e.item.page) > page), 'later PU2 pages stay excluded');
    for (let sample = 0; sample < 20; sample++) {
        const picked = content.select('PU2', 1, page, 5);
        assert.equal(picked.length, 5);
        assert.ok(new Set(picked.map(e => e.type)).size >= 3);
    }
}
assert.ok(!content.buildPool('PU2', 0, 5).entries.some(e => e.item.id), 'Unit 1 cannot appear in starter');
assert.equal(pu2Unit1.find(e => e.id === 'M13').sentences[1], 'Then I get my school clothes and I get ___.');
assert.equal(pu2Unit1.find(e => e.id === 'F3').sentence, 'The cows are eating rocks in the field.');
assert.ok(!pu2Unit1.some(e => ['M23','M24','F25','F26','F27','F28'].includes(e.id)), 'planet items are excluded');
assert.equal(new Set(pu2Unit1.filter(e => e.answer).map(e => e.sentence)).size, 24);
for (const item of pu2Unit1.filter(e => e.prefixes)) {
    assert.equal(item.prefixes.length, item.answers.length);
    item.prefixes.forEach((prefix, i) => assert.ok(item.answers[i].startsWith(prefix)));
}
const pu2Unit2 = content.buildPool('PU2', 2, 24).entries.filter(e => e.item.id && e.item.unit === '2').map(e => e.item);
assert.equal(pu2Unit2.filter(e => e.answers).length, 27);
assert.equal(pu2Unit2.filter(e => e.answer).length, 28);
assert.equal(new Set([...pu2Unit1, ...pu2Unit2].map(e => e.key)).size, 101);
for (const [page, missing, fix] of [[19,6,7],[21,6,7],[22,9,10],[24,6,4]]) {
    const items = pu2Unit2.filter(e => e.page === String(page));
    assert.equal(items.filter(e => e.answers).length, missing);
    assert.equal(items.filter(e => e.answer).length, fix);
    assert.ok(!content.buildPool('PU2', 2, page).entries.some(e => e.item.unit === '2' && Number(e.item.page) > page));
    for (let sample = 0; sample < 20; sample++) {
        const picked = content.select('PU2', 2, page, 5);
        assert.equal(picked.length, 5);
        assert.ok(new Set(picked.map(e => e.type)).size >= 3);
    }
}
assert.ok(!content.buildPool('PU2', 1, 16).entries.some(e => e.item.unit === '2'));
for (const id of ['M22','M23','M24','F25','F26','F27','F28']) {
    const moved = pu2Unit2.find(item => item.id === id);
    assert.equal(moved.page, '24');
    assert.equal(moved.key, 'non-spelling:' + moved.type + ':pu2:2:25:' + id.toLowerCase());
}
assert.deepEqual(Array.from(pu2Unit2.find(e => e.id === 'M1').sentences), ['Sunday comes after ___.', 'Sunday comes before ___.']);
assert.deepEqual(Array.from(pu2Unit2.find(e => e.id === 'M1').answers), ['saturday', 'monday']);
assert.deepEqual(Array.from(pu2Unit2.find(e => e.id === 'M3').sentences), ['Thursday comes before ___.', 'Wednesday comes after ___.']);
assert.deepEqual(Array.from(pu2Unit2.find(e => e.id === 'M3').answers), ['friday', 'tuesday']);
assert.equal(pu2Unit2.find(e => e.id === 'M4').sentences[0], 'Saturday comes before ___.');
for (const [id, prefixes] of [['M10',['t','o']], ['M11',['d','w']], ['M19',['m','m']], ['M20',['m','m']]]) {
    assert.deepEqual(Array.from(pu2Unit2.find(e => e.id === id).prefixes), prefixes);
}
for (const item of pu2Unit2.filter(e => e.prefixes)) {
    assert.equal(item.prefixes.length, item.answers.length);
    item.prefixes.forEach((prefix, i) => assert.ok(item.answers[i].startsWith(prefix)));
}
assert.equal(new Set(pu2Unit2.filter(e => e.answer).map(e => e.sentence)).size, 28);
assert.ok(vm.runInContext("TEACHING_CONTENT.PU2[2][19].sentencePairs.some(p => p.a === 'Tuesday comes after' && p.b === 'Monday.')", sandbox));
assert.ok(!vm.runInContext("TEACHING_CONTENT.PU2[2][19].sentencePairs.some(p => p.a === 'Tuesday comes before' && p.b === 'Monday.')", sandbox));
const pu2Unit3 = content.buildPool('PU2', 3, 40).entries.filter(e => e.item.id && e.item.unit === '3').map(e => e.item);
assert.equal(pu2Unit3.filter(e => e.answers).length, 24);
assert.equal(pu2Unit3.filter(e => e.answer).length, 27);
assert.equal(new Set([...pu2Unit1, ...pu2Unit2, ...pu2Unit3].map(e => e.key)).size, 152);
for (const [page, missing, fix] of [[31,6,5],[33,8,10],[40,10,12]]) {
    const items = pu2Unit3.filter(e => e.page === String(page));
    assert.equal(items.filter(e => e.answers).length, missing);
    assert.equal(items.filter(e => e.answer).length, fix);
    assert.ok(!content.buildPool('PU2', 3, page).entries.some(e => e.item.unit === '3' && Number(e.item.page) > page));
    for (let sample = 0; sample < 20; sample++) {
        const picked = content.select('PU2', 3, page, 5);
        assert.equal(picked.length, 5);
        assert.ok(new Set(picked.map(e => e.type)).size >= 3);
    }
}
assert.ok(!content.buildPool('PU2', 2, 24).entries.some(e => e.item.unit === '3'));
assert.deepEqual(Array.from(pu2Unit3.find(e => e.id === 'M16').sentences), ['___ are you wearing a helmet?', "___ I'm riding my bike."]);
assert.deepEqual(Array.from(pu2Unit3.find(e => e.id === 'M16').answers), ['why','because']);
assert.ok(!pu2Unit3.some(e => e.id === 'F5'));
assert.equal(pu2Unit3.find(e => e.id === 'F22').sentence, "His hair hasn't got any curls. It's curly.");
assert.equal(pu2Unit3.find(e => e.id === 'F22').answer, 'straight');
for (const item of pu2Unit3.filter(e => e.prefixes)) {
    assert.equal(item.prefixes.length, item.answers.length);
    item.prefixes.forEach((prefix, i) => assert.ok(item.answers[i].startsWith(prefix)));
}
assert.equal(new Set(pu2Unit3.filter(e => e.answer).map(e => e.sentence)).size, 27);
const pu2Unit4 = content.buildPool('PU2', 4, 54).entries.filter(e => e.item.id && e.item.unit === '4').map(e => e.item);
assert.equal(pu2Unit4.filter(e => e.answers).length, 30);
assert.equal(pu2Unit4.filter(e => e.answer).length, 40);
assert.equal(new Set([...pu2Unit1, ...pu2Unit2, ...pu2Unit3, ...pu2Unit4].map(e => e.key)).size, 222);
for (const [page, missing, fix] of [[45,4,6],[46,4,4],[47,7,12],[54,15,18]]) {
    const items = pu2Unit4.filter(e => e.page === String(page));
    assert.equal(items.filter(e => e.answers).length, missing);
    assert.equal(items.filter(e => e.answer).length, fix);
    assert.ok(!content.buildPool('PU2', 4, page).entries.some(e => e.item.unit === '4' && Number(e.item.page) > page));
    for (let sample = 0; sample < 20; sample++) {
        const picked = content.select('PU2', 4, page, 5);
        assert.equal(picked.length, 5);
        assert.ok(new Set(picked.map(e => e.type)).size >= 3);
    }
}
assert.ok(!content.buildPool('PU2', 3, 43).entries.some(e => e.item.unit === '4'));
for (const [id, answers] of [['M25',['than','is','than']], ['M26',['bigger','is','than']], ['M27',['than','is','shorter','than']]]) {
    assert.deepEqual(Array.from(pu2Unit4.find(e => e.id === id).answers), answers);
    assert.equal(pu2Unit4.find(e => e.id === id).prefixes, undefined);
}
assert.deepEqual(Array.from(pu2Unit4.find(e => e.id === 'M27').sentences), ['My hair is longer ___ yours.', 'Your hair ___ ___ ___ mine.']);
for (const id of ['M28','M29','M30']) {
    assert.deepEqual(Array.from(pu2Unit4.find(e => e.id === id).answers), ['floor','roof']);
    assert.equal(pu2Unit4.find(e => e.id === id).prefixes, undefined);
}
for (const id of ['F19','F20','F21','F22','F23']) assert.equal(pu2Unit4.find(e => e.id === id).wrongIndex, 5);
for (const item of pu2Unit4.filter(e => e.prefixes)) {
    assert.equal(item.prefixes.length, item.answers.length);
    item.prefixes.forEach((prefix, i) => assert.ok(item.answers[i].startsWith(prefix)));
}
assert.equal(new Set(pu2Unit4.filter(e => e.answer).map(e => e.sentence)).size, 40);
const pu2Unit5 = content.buildPool('PU2', 5, 62).entries.filter(e => e.item.id && e.item.unit === '5').map(e => e.item);
assert.equal(pu2Unit5.filter(e => e.answers).length, 28);
assert.equal(pu2Unit5.filter(e => e.answer).length, 34);
assert.equal(new Set([...pu2Unit1, ...pu2Unit2, ...pu2Unit3, ...pu2Unit4, ...pu2Unit5].map(e => e.key)).size, 284);
for (const [page, missing, fix] of [[57,6,8],[59,10,14],[60,8,8],[62,4,4]]) {
    const items = pu2Unit5.filter(e => e.page === String(page));
    assert.equal(items.filter(e => e.answers).length, missing);
    assert.equal(items.filter(e => e.answer).length, fix);
    assert.ok(!content.buildPool('PU2', 5, page).entries.some(e => e.item.unit === '5' && Number(e.item.page) > page));
    for (let sample = 0; sample < 20; sample++) {
        const picked = content.select('PU2', 5, page, 5);
        assert.equal(picked.length, 5);
        assert.ok(new Set(picked.map(e => e.type)).size >= 3);
    }
}
assert.ok(pu2Unit5.filter(e => e.page === '59').every(e => e.key === 'non-spelling:' + e.type + ':pu2:5:60:' + e.id.toLowerCase()));
assert.ok(!content.buildPool('PU2', 4, 54).entries.some(e => e.item.unit === '5'));
for (const [id, answers] of [['M25',['meat','fish','carnivores']], ['M26',['meat','plants','omnivores']], ['M27',['plants','herbivores']], ['M28',['bears','polar','bears']]]) {
    assert.deepEqual(Array.from(pu2Unit5.find(e => e.id === id).answers), answers);
}
assert.equal(pu2Unit5.find(e => e.id === 'M2').sentences[0], 'A ___ is a big cat with long hair.');
assert.equal(pu2Unit5.find(e => e.id === 'M3').sentences[1], 'A ___ is a colourful bird that can sometimes speak.');
assert.equal(pu2Unit5.find(e => e.id === 'F11').wrongIndex, 10);
for (const [id, sentence, answer] of [
    ['F31', "Lions eat plants. They're carnivores.", 'meat'],
    ['F32', "Rabbits eat meat. They're herbivores.", 'plants'],
    ['F33', "People eat both meat and poopoo. We're omnivores.", 'plants']
]) {
    assert.equal(pu2Unit5.find(e => e.id === id).sentence, sentence);
    assert.equal(pu2Unit5.find(e => e.id === id).answer, answer);
}
for (const item of pu2Unit5.filter(e => e.prefixes)) {
    assert.equal(item.prefixes.length, item.answers.length);
    item.prefixes.forEach((prefix, i) => assert.ok(item.answers[i].startsWith(prefix)));
}
assert.equal(new Set(pu2Unit5.filter(e => e.answer).map(e => e.sentence)).size, 34);
const pu2Unit6 = content.buildPool('PU2', 6, 81).entries.filter(e => e.item.id && e.item.unit === '6').map(e => e.item);
assert.equal(pu2Unit6.filter(e => e.answers).length, 31);
assert.equal(pu2Unit6.filter(e => e.answer).length, 37);
assert.ok(!pu2Unit6.some(e => e.id === 'M5' || e.id === 'F5'));
assert.equal(new Set([...pu2Unit1, ...pu2Unit2, ...pu2Unit3, ...pu2Unit4, ...pu2Unit5, ...pu2Unit6].map(e => e.key)).size, 352);
for (const [page, missing, fix] of [[69,6,6],[71,7,10],[72,6,7],[74,8,8],[81,4,6]]) {
    const items = pu2Unit6.filter(e => e.page === String(page));
    assert.equal(items.filter(e => e.answers).length, missing);
    assert.equal(items.filter(e => e.answer).length, fix);
    assert.ok(!content.buildPool('PU2', 6, page).entries.some(e => e.item.unit === '6' && Number(e.item.page) > page));
    for (let sample = 0; sample < 20; sample++) {
        const picked = content.select('PU2', 6, page, 5);
        assert.equal(picked.length, 5);
        assert.ok(new Set(picked.map(e => e.type)).size >= 3);
    }
}
assert.ok(!content.buildPool('PU2', 5, 62).entries.some(e => e.item.unit === '6'));
assert.deepEqual(Array.from(vm.runInContext("AVAILABLE_CONTENT.PU2['6']", sandbox)), [69,71,72,74,81]);
assert.equal(content.buildPool('PU2', 6, 78).entries.length, 0, 'legacy page is not selectable for new assignments');
const relocatedKeys = pu2Unit6.filter(e => ['69','71','72'].includes(e.page)).map(e => e.key).sort();
assert.ok(relocatedKeys.every(key => key.includes(':pu2:6:78:')), 'moved boards keep their review identities');
for (const kind of ['authActiveUser','selectedClassContent']) {
    vm.runInContext(kind + " = {book:'PU2', unit:6, page:78}", sandbox);
    assert.deepEqual(content.buildPool('PU2', 6, 78, {pageOnly:true}).entries.filter(e => e.item.id).map(e => e.key).sort(),
        relocatedKeys, 'legacy placement and resumed page preserve all 42 boards with no duplicates');
    assert.equal(content.buildPool('PU2', 6, 81).entries.filter(e => e.item.unit === '6' && e.item.id).length, 68);
    vm.runInContext(kind + ' = null', sandbox);
}
assert.equal(content.buildPool('PU2', 6, 69, {pageOnly:true}).entries.length, 12, 'weather has no past-tense scramble or dialogue');
for (const [id, sentences, answers] of [
    ['M13', ['It ___ cold yesterday.','___ hot today.'], ['was',"it's"]],
    ['M14', ['We ___ on holiday last week.','___ at school today.'], ['were',"we're"]]
]) {
    const item = pu2Unit6.find(e => e.id === id);
    assert.deepEqual(Array.from(item.sentences), sentences);
    assert.deepEqual(Array.from(item.answers), answers);
    assert.equal(item.prefixes, undefined);
}
for (const id of ['F25','F26']) assert.equal(pu2Unit6.find(e => e.id === id).wrongIndex, 5);
for (const item of pu2Unit6.filter(e => e.prefixes)) {
    assert.equal(item.prefixes.length, item.answers.length);
    item.prefixes.forEach((prefix, i) => assert.ok(item.answers[i].startsWith(prefix)));
}
assert.equal(new Set(pu2Unit6.filter(e => e.answer).map(e => e.sentence)).size, 37);
const weatherPage = vm.runInContext("TEACHING_CONTENT.PU2['6']['74']", sandbox);
assert.deepEqual(Array.from(weatherPage.vocab), ['weather','weather report','weather map','warm','cool','ago']);
assert.equal(weatherPage.sentences.length, 12);
assert.equal(weatherPage.sentencePairs.length, 12);
assert.equal(new Set(weatherPage.sentencePairs.map(p=>p.a)).size, 12);
assert.equal(new Set(weatherPage.sentencePairs.map(p=>p.b)).size, 12);
const weatherPool = content.buildPool('PU2', 6, 74, {pageOnly:true}).entries;
assert.equal(weatherPool.filter(e=>e.item.type==='sentence-match').length,4);
assert.equal(weatherPool.filter(e=>e.item.type==='sentence-scramble').length,12);
assert.equal(weatherPool.filter(e=>e.item.type==='find-fix').length,8);
assert.equal(weatherPool.filter(e=>e.item.type==='missing-word').length,8);
const authoredPairKeys = new Set(weatherPage.sentencePairs.map(sandbox.itemKey));
const missingWeather = weatherPool.find(e=>e.item.id==='M31').item;
assert.deepEqual(Array.from(missingWeather.sentences), ['It ___ cool today.','It ___ warm yesterday.']);
assert.deepEqual(Array.from(missingWeather.answers), ['is','was']);
for (const entry of weatherPool) {
    assert.equal(entry.item.page,'74');
    if(entry.item.type==='sentence-match') {
        assert.equal(entry.item.pairs.length,3);
        assert.ok(entry.item.pairs.every(p=>authoredPairKeys.has(sandbox.itemKey(p))));
    }
}
for(let i=0;i<100;i++){
    const study=content.selectPage('PU2',6,74,5);
    assert.equal(study.length,5);
    assert.ok(study.every(i=>i.page==='74'));
    for(const board of study.filter(i=>i.type==='sentence-match')) {
        assert.equal(board.pairs.length,3);
        assert.ok(board.pairs.every(p=>authoredPairKeys.has(sandbox.itemKey(p))));
    }
}
// Actual display translation and contextual image functions rather than a copied lookup.
const gameSource=fs.readFileSync('game.js','utf8');
vm.runInContext(gameSource.slice(gameSource.indexOf('function getSelectedContentBook()'), gameSource.indexOf('function showTranslation(')),sandbox);
sandbox.selectedClassContent={book:'PU2',unit:'6',page:'74'};
for(const word of [...weatherPage.vocab,...weatherPage.sentences]) {
    assert.ok(/[\u3400-\u9fff]/.test(sandbox.getLocalTranslation(word)), word+' has a contextual Chinese translation');
}
assert.equal(sandbox.getLocalTranslation('cool'),'\u51c9\u723d\u7684');
sandbox.selectedClassContent={book:'PU2',unit:'5',page:'62'};
assert.equal(sandbox.getLocalTranslation('cool'),'\u9177');
sandbox.STUDY_STATE={active:true,srFinalized:false,previewNote:{book:'PU2',unit:'6',page:'74'}};
assert.equal(sandbox.getLocalTranslation('cool'),'\u51c9\u723d\u7684');
sandbox.STUDY_STATE=null;
sandbox.selectedClassContent=null;
const assetSource=fs.readFileSync('asset_cache.js','utf8');
vm.runInContext(assetSource.slice(assetSource.indexOf('  function contextualVocabImagePath('),assetSource.indexOf('  function audioPath(')),sandbox);
for(const word of weatherPage.vocab){
    const image=sandbox.contextualVocabImagePath(word,'PU2',6);
    assert.ok(image && fs.existsSync(image),word+' has a real contextual illustration');
    assert.ok(fs.statSync(image).size <100000,word+' image remains under 100 KB');
}
vm.runInContext(assetSource.slice(assetSource.indexOf('  function audioPath('),assetSource.indexOf('  // Prefetch the CURRENT teaching page')),sandbox);
for(const [word,file] of Object.entries({'weather':'weather-study','weather report':'weather-report','weather map':'weather-map','warm':'warm','cool':'cool','ago':'ago-word'})) {
    assert.equal(sandbox.audioPath(word,'PU2',6),'pu2_u6_p74_assets/audio/'+file+'.mp3');
    assert.equal(sandbox.audioPath(word,'PU2',5),'audio_mp3/'+word+'.mp3','other units keep generic audio');
}
console.log('PU2 U6 p74: 6 illustrated contextual words, 12 translated scrambles, 16 typed boards, 12 same-page match pairs and 100 isolated preview-study rounds passed.');
const pu2Unit7 = content.buildPool('PU2', 7, 87).entries.filter(e => e.item.id && e.item.unit === '7').map(e => e.item);
assert.equal(pu2Unit7.filter(e => e.answers).length, 28);
assert.equal(pu2Unit7.filter(e => e.answer).length, 36);
assert.equal(new Set([...pu2Unit1, ...pu2Unit2, ...pu2Unit3, ...pu2Unit4, ...pu2Unit5, ...pu2Unit6, ...pu2Unit7].map(e => e.key)).size, 416);
for (const [page, missing, fix] of [[83,6,8],[85,10,12],[87,12,16]]) {
    const items = pu2Unit7.filter(e => e.page === String(page));
    assert.equal(items.filter(e => e.answers).length, missing);
    assert.equal(items.filter(e => e.answer).length, fix);
    assert.ok(!content.buildPool('PU2', 7, page).entries.some(e => e.item.unit === '7' && Number(e.item.page) > page));
    for (let sample = 0; sample < 20; sample++) {
        const picked = content.select('PU2', 7, page, 5);
        assert.equal(picked.length, 5);
        assert.ok(new Set(picked.map(e => e.type)).size >= 3);
    }
}
assert.ok(!content.buildPool('PU2', 6, 81).entries.some(e => e.item.unit === '7'));
const pu2Unit7M1 = pu2Unit7.find(e => e.id === 'M1');
assert.deepEqual(Array.from(pu2Unit7M1.sentences), ["I've got some bread and some ___.", 'I can make a ___ ___.']);
assert.deepEqual(Array.from(pu2Unit7M1.answers), ['cheese','cheese','sandwich']);
assert.deepEqual(Array.from(pu2Unit7M1.prefixes), ['ch','ch','s']);
for (const item of pu2Unit7.filter(e => e.prefixes)) {
    assert.equal(item.prefixes.length, item.answers.length);
    item.prefixes.forEach((prefix, i) => assert.ok(item.answers[i].startsWith(prefix)));
}
assert.equal(new Set(pu2Unit7.filter(e => e.answer).map(e => e.sentence)).size, 36);
const pu2Unit8 = content.buildPool('PU2', 8, 104).entries.filter(e => e.item.id && e.item.unit === '8').map(e => e.item);
assert.equal(pu2Unit8.filter(e => e.answers).length, 29);
assert.equal(pu2Unit8.filter(e => e.answer).length, 39);
assert.ok(!pu2Unit8.some(e => e.id === 'M30' || e.id === 'F40'));
assert.equal(new Set([...pu2Unit1, ...pu2Unit2, ...pu2Unit3, ...pu2Unit4, ...pu2Unit5, ...pu2Unit6, ...pu2Unit7, ...pu2Unit8].map(e => e.key)).size, 484);
const movedRoadSafetyBoards = pu2Unit8.filter(e => e.page === '100');
assert.deepEqual(Array.from(movedRoadSafetyBoards, e => e.id).sort(), ['F38', 'F39', 'M27', 'M28', 'M29']);
for (const e of movedRoadSafetyBoards) {
    assert.equal(e.srPage, '104');
    assert.equal(e.key, ('non-spelling:' + e.type + ':PU2:8:104:' + e.id).toLowerCase());
}
for (const [page, missing, fix] of [[95,4,6],[96,7,10],[97,5,6],[98,10,15],[100,3,2],[104,0,0]]) {
    const items = pu2Unit8.filter(e => e.page === String(page));
    assert.equal(items.filter(e => e.answers).length, missing);
    assert.equal(items.filter(e => e.answer).length, fix);
    assert.ok(!content.buildPool('PU2', 8, page).entries.some(e => e.item.unit === '8' && Number(e.item.page) > page));
    for (let sample = 0; sample < 20; sample++) {
        const picked = content.select('PU2', 8, page, 5);
        assert.equal(picked.length, 5);
        assert.ok(new Set(picked.map(e => e.type)).size >= 3);
    }
}
assert.ok(!content.buildPool('PU2', 7, 93).entries.some(e => e.item.unit === '8'));
for (const [id, answers, prefixes] of [
    ['M7',['lost','found'],['l','f']], ['M8',['gave','hid'],['g','h']],
    ['M10',['sat','was','slept'],['s','w','s']], ['M29',['crossing','light'],['c','l']]
]) {
    const item = pu2Unit8.find(e => e.id === id);
    assert.deepEqual(Array.from(item.answers), answers);
    assert.deepEqual(Array.from(item.prefixes), prefixes);
}
assert.equal(pu2Unit8.find(e => e.id === 'M2').sentences[1], 'We use a ___ to know where to go.');
assert.equal(pu2Unit8.find(e => e.id === 'M5').sentences[1], 'He cooked his lunch at home, then ___ it on the train.');
assert.equal(pu2Unit8.find(e => e.id === 'M8').sentences[1], "She and Grandpa ___ behind the sofa and said 'Surprise!' when I came in.");
for (const [id, sentence, wrong, answer] of [
    ['F1','We leave our car in the car station.','station','park'],
    ['F2','We catch a train at the train park.','park','station'],
    ['F3','We have to buy a sandwich to get on the train.','sandwich','ticket'],
    ['F4','We use a menu to know where to go.','menu','map'],
    ['F29','We can catch a bus at the bus park.','park','station']
]) {
    const item = pu2Unit8.find(e => e.id === id);
    assert.equal(item.sentence, sentence); assert.equal(item.wrongWord, wrong); assert.equal(item.answer, answer);
}
for (const item of pu2Unit8.filter(e => e.prefixes)) {
    assert.equal(item.prefixes.length, item.answers.length);
    item.prefixes.forEach((prefix, i) => assert.ok(item.answers[i].startsWith(prefix)));
}
assert.equal(new Set(pu2Unit8.filter(e => e.answer).map(e => e.sentence)).size, 39);
const pu2Unit9 = content.buildPool('PU2', 9, 119).entries.filter(e => e.item.id && e.item.unit === '9').map(e => e.item);
assert.equal(pu2Unit9.filter(e => e.answers).length, 28);
assert.equal(pu2Unit9.filter(e => e.answer).length, 34);
assert.ok(!pu2Unit9.some(e => e.id === 'F22' || e.id === 'F23'));
assert.equal(new Set([...pu2Unit1, ...pu2Unit2, ...pu2Unit3, ...pu2Unit4, ...pu2Unit5, ...pu2Unit6, ...pu2Unit7, ...pu2Unit8, ...pu2Unit9].map(e => e.key)).size, 546);
for (const [page, missing, fix] of [[107,6,8],[109,8,10],[116,8,8],[119,6,8]]) {
    const items = pu2Unit9.filter(e => e.page === String(page));
    assert.equal(items.filter(e => e.answers).length, missing);
    assert.equal(items.filter(e => e.answer).length, fix);
    assert.ok(!content.buildPool('PU2', 9, page).entries.some(e => e.item.unit === '9' && Number(e.item.page) > page));
    for (let sample = 0; sample < 20; sample++) {
        const picked = content.select('PU2', 9, page, 5);
        assert.equal(picked.length, 5);
        assert.ok(new Set(picked.map(e => e.type)).size >= 3);
    }
}
assert.ok(!content.buildPool('PU2', 8, 104).entries.some(e => e.item.unit === '9'));
for (const [id, answers, prefixes] of [
    ['M8',['more','exciting','boring','than'],['','e','b','']],
    ['M9',['more','difficult','dangerous','than'],['','d','d','']],
    ['M10',['was','easier','is','hungrier','than'],['w','e','','h','t']],
    ['M11',['thirstier','than','was','more','than'],['t','t','','','']],
    ['M13',['is','more','than'],['','m','t']],
    ['M14',['is','more','than','was','more','boring','than'],['','','','w','','b','']],
    ['M17',['one','of','the','most','the','most'],['o','o','','m','','']],
    ['M18',['the','most','one','of','the','most'],['','m','o','o','','']]
]) {
    const item = pu2Unit9.find(e => e.id === id);
    assert.deepEqual(Array.from(item.answers), answers);
    assert.deepEqual(Array.from(item.prefixes), prefixes);
}
assert.equal(pu2Unit9.find(e => e.id === 'M3').sentences[1], "I'm ___ of big, angry dogs.");
assert.deepEqual(Array.from(pu2Unit9.find(e => e.id === 'M13').sentences), ['This game ___ ___ exciting ___ that one.']);
assert.equal(pu2Unit9.find(e => e.id === 'M17').sentences[0], 'This is ___ ___ ___ ___ beautiful cities in the world.');
for (const [id, sentence, answer] of [
    ['F6','The ride was boring. Everyone thought it was so much fun!','exciting'],
    ['F7','The test was easy. Everyone got 0/100.','difficult'],
    ['F8','Fighting bears is very safe. You can get badly hurt doing it.','dangerous']
]) {
    assert.equal(pu2Unit9.find(e => e.id === id).sentence, sentence);
    assert.equal(pu2Unit9.find(e => e.id === id).answer, answer);
}
for (const item of pu2Unit9.filter(e => e.prefixes)) {
    assert.equal(item.prefixes.length, item.answers.length);
    item.prefixes.forEach((prefix, i) => assert.ok(item.answers[i].startsWith(prefix)));
}
assert.equal(new Set(pu2Unit9.filter(e => e.answer).map(e => e.sentence)).size, 34);
for (const item of [...unit1, ...unit2, ...unit3, ...unit4, ...unit5, ...unit6, ...unit7, ...unit8, ...unit9, ...pu2Unit1, ...pu2Unit2, ...pu2Unit3, ...pu2Unit4, ...pu2Unit5, ...pu2Unit6, ...pu2Unit7, ...pu2Unit8, ...pu2Unit9]) {
    if (item.answers) assert.equal(item.sentences.join(' ').split('___').length - 1, item.answers.length, item.id + ' has one target per blank');
    else if (Number.isInteger(item.wrongIndex)) assert.equal(item.sentence.split(' ')[item.wrongIndex].replace(/[.,!?]+$/, '').toLowerCase(), item.wrongWord, item.id + ' explicitly identifies its repeated wrong token');
    else assert.equal(item.sentence.split(' ').filter(word => word.replace(/[.,!?]+$/, '').toLowerCase() === item.wrongWord).length, 1, item.id + ' identifies exactly one wrong token');
}
for (let sample = 0; sample < 100; sample++) {
    const picked = content.select('PU3', 1, 16, 5);
    assert.equal(picked.length, 5);
    assert.ok(new Set(picked.map(e => e.type)).size >= 3, 'Unit 1 selects a varied five-board round');
    const next = content.select('PU3', 2, 28, 5);
    assert.equal(next.length, 5);
    assert.ok(new Set(next.map(e => e.type)).size >= 3, 'Unit 2 selects a varied five-board round');
    const third = content.select('PU3', 3, 36, 5);
    assert.equal(third.length, 5);
    assert.ok(new Set(third.map(e => e.type)).size >= 3, 'Unit 3 selects a varied five-board round');
}
for (let sample = 0; sample < 400; sample++) {
    const picked = content.select('PU3', 9, 109, 5);
    assert.equal(picked.length, 5);
    assert.ok(new Set(picked.map(p => p.type)).size >= 3, 'five boards include at least three eligible types');
    assert.equal(new Set(picked.map(p => p.type + ':' + p.key)).size, 5, 'boards are unique');
    const pairKeys = picked.flatMap(p => p.pairs || []).map(sandbox.itemKey);
    assert.equal(new Set(pairKeys).size, pairKeys.length, 'matching pairs are never repeated within the round');
    for (const board of picked.filter(p => p.type === 'sentence-match')) assert.equal(board.pairs.length, 3, 'one matching board contains three pairs');
}
vm.runInContext(`
TEACHING_CONTENT.pilot = { '1': {
  '1': { vocab: ['old'], sentences: Array.from({length:12}, (_,i) => 'Old sentence '+i+'.'), sentencePairs: [] },
  '2': { vocab: ['new'], sentences: Array.from({length:12}, (_,i) => 'New sentence '+i+'.'), sentencePairs: [], nonSpellingExercises: [
    ...Array.from({length:5}, (_,i) => ({type:'missing-word',id:'m'+i,sentences:['I ___ here.'],answers:['am']})),
    ...Array.from({length:5}, (_,i) => ({type:'find-fix',id:'f'+i,sentence:'I is here.',wrongWord:'is',answer:'am'})),
    { type:'sentence-match',pairs:Array.from({length:6}, (_,i)=>({a:'Question '+i,b:'Answer '+i})) },
    ...Array.from({length:12}, (_,i) => ({type:'sentence-scramble',sentence:'New sentence '+i+'.'}))
  ] },
  '3': { vocab:['future'],sentences:['Future sentence.'],sentencePairs:[] }
} };
AVAILABLE_CONTENT.pilot = { '1':[1,2,3] };
`, sandbox);
const pool = content.buildPool('pilot', 1, 2).entries;
assert.equal(pool.some(e => e.item.page === '3'), false, 'future curriculum stays excluded');
const cooledTyped = { sentences: {}, sentencePairs: {} };
for (const e of pool.filter(e => e.item.id)) cooledTyped.sentences[e.key] = { dueAfterSession: 10, lastResult: 'success' };
for (let i = 0; i < 40; i++) {
    const picked = content.select('pilot', 1, 2, 5, { srState: cooledTyped, session: 5 });
    assert.equal(picked.length, 5);
    assert.equal(picked.some(p => p.id), false, 'cooldown types are not pulled merely to force variety');
    assert.equal(new Set(picked.map(p => p.type)).size, 2, 'two eligible types remain a valid round');
}
const allCooled = { sentences: {}, sentencePairs: {} };
for (const e of pool) {
    for (const key of e.item.pairs ? e.item.pairs.map(sandbox.itemKey) : [e.key]) {
        allCooled[e.item.srType][key] = { dueAfterSession: 10, lastResult: 'success' };
    }
}
const due = pool.find(e => e.item.type === 'sentence-scramble');
allCooled.sentences[due.key] = { dueAfterSession: 4, lastResult: 'failure' };
const shortage = content.select('pilot', 1, 2, 5, { srState: allCooled, session: 5 });
assert.equal(shortage.length, 5, 'cooldown fills real shortages');
assert.ok(shortage.some(e => e.key === due.key), 'due failure stays in the shortage-filled round');
const duePair = pool.find(e => e.item.pairs).item.pairs[0];
allCooled.sentencePairs[sandbox.itemKey(duePair)] = { dueAfterSession: 4, lastResult: 'failure' };
const duePairRound = content.select('pilot', 1, 2, 5, { srState: allCooled, session: 5 });
assert.ok(duePairRound.some(e => e.pairs && e.pairs.some(p => sandbox.itemKey(p) === sandbox.itemKey(duePair))), 'one due matching pair is still reviewed with cooldown board partners');
const partialBoard = content.buildPool('pilot', 1, 2, { srState: allCooled, session: 5 }).entries.find(e => e.item.pairs && e.item.pairs.some(p => sandbox.itemKey(p) === sandbox.itemKey(duePair)));
assert.equal(partialBoard.varietyEligible, false, 'cooldown partners cannot be used solely for the variety quota');
const floor = content.select('pilot', 1, 2, 5, { srState: allCooled, session: 0 });
assert.equal(floor.length, 5, 'all-cooldown pool still produces a full round');
const legacyOnly = content.select('pilot', 1, 1, 5);
assert.ok(legacyOnly.every(e => e.type === 'sentence-scramble'), 'a page with just one type still works');
let nearest = 0;
for (let i = 0; i < 400; i++) {
    const picked = content.select('pilot', 1, 2, 1, { srState: cooledTyped, session: 5 });
    if (picked[0].page === '2') nearest++;
}
assert.ok(nearest > 320, 'nearer pages receive greater sampling weight');
const typed = pool.find(e => e.item.type === 'missing-word').item;
const oldState = { vocab: { old: { lastResult: 'success' } }, sentences: { old: { lastResult: 'success' } }, sentencePairs: {} };
const updated = sandbox.updateSRStateForSession(oldState, [{ type: 'sentences', key: typed.key, firstAttempt: false }], 5);
const delta = sandbox.extractSRDelta(updated, 5);
const merged = sandbox.mergeSRDelta(oldState, delta);
assert.equal(merged.sentences[typed.key].lastResult, 'failure', 'new IDs survive the existing SR delta wire format');
assert.equal(merged.sentences.old.lastResult, 'success', 'legacy sentence history survives new updates');
assert.equal(merged.vocab.old.lastResult, 'success', 'legacy vocabulary history survives new updates');
function enabledAt(address) {
    const location = new URL(address);
    const context = { window: { location }, URLSearchParams };
    vm.createContext(context);
    return vm.runInContext(fs.readFileSync('config.js', 'utf8') + '\nNON_SPELLING_ENABLED;', context);
}
assert.equal(enabledAt('https://vpietri-stack.github.io/Classroom-survivors/index.html'), true, 'production enables the released mixed flow');
assert.equal(enabledAt('https://vpietri-stack.github.io/Classroom-survivors/index.html?nonspelling=0'), false, 'production retains the diagnostic legacy-flow override');
assert.equal(enabledAt('https://example.com/unrelated/index.html'), false, 'unrelated deployments remain excluded');
assert.equal(enabledAt('https://vpietri-stack.github.io/Classroom-survivors-preview/index.html'), true, 'preview enables the mixed flow');
assert.equal(enabledAt('http://localhost:8123/index.html'), true, 'local development enables the mixed flow');
assert.equal(enabledAt('https://vpietri-stack.github.io/Classroom-survivors-preview/index.html?nonspelling=0'), false, 'preview can still verify the legacy flow');
console.log('Mixed non-spelling selection: 400 varied rounds, cooldown, proximity, vocabulary and SR compatibility passed.');

// Power Up 2 p. 66 supplements the poster set with only the approved Study items.
{
    const draft = JSON.parse(vm.runInContext("JSON.stringify(TEACHING_CONTENT.PU2['5']['66'])", sandbox));
    assert.deepEqual(Array.from(vm.runInContext("AVAILABLE_CONTENT.PU2['5']", sandbox)), [57, 59, 60, 62, 64, 66]);
    assert.deepEqual(draft.vocab, ["Why don't we", "Shall we", "Let's", "How about", "why"]);
    assert.equal(draft.sentences.length, 5);
    assert.equal(draft.sentencePairs.length, 6);
    for (const key of [...draft.vocab, ...draft.sentences]) assert.match(translations[key], /[\u3400-\u9fff]/u, 'Chinese hint for ' + key);
    assert.match(translations["Why don't we"], /提议/);
    assert.match(translations.why, /原因/);
    const exactPage = content.buildPool('PU2', 5, 66, { pageOnly: true }).entries.map(e => e.item);
    assert.ok(exactPage.every(item => item.book === 'PU2' && item.page === '66'));
    const missing = exactPage.filter(item => item.type === 'missing-word');
    assert.equal(missing.length, 3);
    assert.deepEqual(Array.from(missing, item => Array.from(item.answers)), [['why', 'because'], ['shall', "let's"], ['how', 'food']]);
    assert.ok(missing.every(item => item.showBlankLength));
    assert.deepEqual(Array.from(missing[1].givenPositions[1]), [3], 'apostrophe is already supplied');
    assert.equal(missing[2].prefixes[0], '', 'the How blank is entirely empty as specified');
    const fixes = exactPage.filter(item => item.type === 'find-fix');
    assert.equal(fixes.length, 4);
    assert.deepEqual(Array.from(fixes, item => [item.wrongWord, item.wrongIndex, item.answer]),
        [['what', 0, 'why'], ['how', 0, 'shall'], ['draw', 2, 'drawing'], ['buys', 1, 'buy']]);
    assert.ok(!content.buildPool('PU2', 5, 64).entries.some(e => e.item.page === '66'));
    console.log('PU2 p. 66: approved inventory, translations, fixed apostrophe and page boundaries passed.');
}

const unit8Pu1Typed = new Map();
for (const [page, missing, fixes] of [[95,8,10], [97,10,14], [98,9,11], [100,6,8]]) {
    const items = content.buildPool('PU1', 8, page, {pageOnly:true}).entries.map(e=>e.item);
    const typed = items.filter(e=>e.id && ['missing-word','find-fix'].includes(e.type));
    assert.equal(typed.filter(e=>e.type==='missing-word').length, missing);
    assert.equal(typed.filter(e=>e.type==='find-fix').length, fixes);
    const exact = vm.runInContext('TEACHING_CONTENT.PU1[8]['+page+']',sandbox);
    assert.equal(items.filter(e=>e.type==='sentence-scramble').length, exact.sentences.length);
    assert.ok(typed.every(e=>e.book==='PU1'&&e.unit==='8'&&e.page===String(page)));
    for (const item of typed) {
        assert.ok(!unit8Pu1Typed.has(item.id), 'Unit 8 IDs stay unique');
        unit8Pu1Typed.set(item.id,item);
        if (item.type==='missing-word') {
            assert.equal((item.sentences.join(' ').match(/___/g)||[]).length,item.answers.length,item.id);
            for (const [i,a] of item.answers.entries()) {
                const lead=item.prefixes?.[i]||'';
                assert.ok(a.startsWith(lead),item.id);
                assert.ok((item.givenPositions?.[i]||[]).every(p=>p>=lead.length&&p<a.length),item.id);
            }
        } else {
            const tokens=item.sentence.split(' ').map(t=>t.replace(/[.,!?]+$/,'').toLowerCase());
            assert.equal(Number.isInteger(item.wrongIndex)?tokens[item.wrongIndex]===item.wrongWord:tokens.filter(t=>t===item.wrongWord).length===1,true,item.id);
        }
    }
}
assert.equal(unit8Pu1Typed.size,76);
const pu1Unit8 = vm.runInContext('TEACHING_CONTENT.PU1[8]', sandbox);
assert.deepEqual(Array.from(vm.runInContext('AVAILABLE_CONTENT.PU1[8]', sandbox)), [95, 97, 98, 100]);
assert.deepEqual([pu1Unit8[98].vocab.length, pu1Unit8[98].sentences.length, pu1Unit8[98].sentencePairs.length], [16, 9, 10]);
assert.equal(pu1Unit8[99], undefined);
assert.deepEqual([pu1Unit8[100].vocab.length, pu1Unit8[100].sentences.length, pu1Unit8[100].sentencePairs.length], [10, 10, 7]);
const p100Matches = content.buildPool('PU1', 8, 100, { pageOnly: true }).entries.filter(e => e.item.type === 'sentence-match');
assert.ok(p100Matches.every(board => board.item.page === '100' && board.item.pairs.length === 3));
assert.equal(new Set(p100Matches.flatMap(board => board.item.pairs.map(sandbox.itemKey))).size, 7);
assert.ok(p100Matches.some(board => board.item.pairs.some(pair => pair.b === 'A detached house.')));
const p100Scope = require('./api/src/functions/shared/previewNotesCore').find('pu1-u8-p100').scopedStudy;
assert.deepEqual(Object.keys(p100Scope.words).sort(), Array.from(pu1Unit8[100].vocab).sort());
assert.deepEqual(p100Scope.scrambles.slice().sort(), Array.from(pu1Unit8[100].sentences).sort());
assert.deepEqual(p100Scope.pairs.map(sandbox.itemKey).sort(), Array.from(pu1Unit8[100].sentencePairs, sandbox.itemKey).sort());
assert.deepEqual(p100Scope.typedIds.slice().sort(), Array.from(unit8Pu1Typed.values()).filter(i=>i.page==='100').map(i=>i.id).sort());
for(let i=0;i<100;i++){
    const items = content.selectPage('PU1','8','100',5,{
        acceptItem: item => p100Scope.typedIds.includes(item.id) || (item.type === 'sentence-scramble' && p100Scope.scrambles.includes(item.sentence)),
        acceptPair: pair => p100Scope.pairs.some(p=>sandbox.itemKey(p)===sandbox.itemKey(pair))
    });
    assert.equal(items.length,5);
    assert.ok(items.every(item=>item.page==='100'));
    assert.ok(items.filter(item=>item.pairs).every(item=>item.pairs.length===3));
}
for (const word of pu1Unit8[100].vocab) {
    assert.ok(vm.runInContext('LOCAL_TRANSLATIONS['+JSON.stringify(word)+']',sandbox));
    const img = fs.statSync('images/vocab/'+word.replace(/ /g,'-')+'.png');
    assert.ok(img.size>0&&img.size<100000);
}
for (const line of pu1Unit8[100].sentences) assert.ok(vm.runInContext('LOCAL_TRANSLATIONS['+JSON.stringify(line)+']',sandbox));
assert.ok(!content.buildPool('PU1', 8, 98).entries.some(e => e.item.pairs?.some(p => p.b === "A detached house.")));
const pu1p100 = pu1Unit8[100].nonSpellingExercises;
pu1p100.push({ type: 'sentence-match', pairs: [{ a: 'Where is the lamp?', b: 'On the desk.' }] });
const filteredPreviewItems = content.selectPage('PU1', '8', '100', 5, {
    acceptItem: item => item.id === 'M28',
    acceptPair: pair => pair.b === 'A detached house.'
});
assert.equal(filteredPreviewItems.length, 2);
assert.ok(filteredPreviewItems.every(item => item.page === '100'));
assert.equal(filteredPreviewItems.find(item => item.type === 'sentence-match').pairs.length, 1);
assert.equal(filteredPreviewItems.find(item => item.type === 'missing-word').id, 'M28');
pu1p100.pop();
for (const item of unit8Pu1Typed.values()) {
    if (item.page === '98' || item.id === 'M28') {
        assert.equal(item.key, ['non-spelling', item.type, 'pu1', '8', '99', item.id.toLowerCase()].join(':'));
    }
}
assert.deepEqual(Array.from(unit8Pu1Typed.get('M28').prefixes), ['houseb', 'treeh']);
assert.equal(unit8Pu1Typed.get('M28').page, '100');
assert.ok(!content.buildPool('PU1', 8, 98).entries.some(e => e.item.unit === '8' && e.item.id === 'M28'));
assert.equal(content.buildPool('PU1', 8, 99).activeIndex, -1);
vm.runInContext("selectedClassContent = {book: 'PU1', unit: '8', page: '99'}", sandbox);
assert.ok(content.buildPool('PU1', 8, 99).entries.some(e => e.item.unit === '8' && e.item.page === '98'));
assert.ok(!content.buildPool('PU1', 8, 99).entries.some(e => e.item.unit === '8' && e.item.id === 'M28'));
assert.equal(content.buildPool('PU1', 8, 99, {pageOnly:true}).entries.length, 0);
vm.runInContext('selectedClassContent = null', sandbox);
assert.deepEqual([...unit8Pu1Typed.get('M1').givenPositions[1]],[3]);
assert.equal(unit8Pu1Typed.get('M2').sentences[1],"Mum's cooking dinner in the ___.");
assert.equal(unit8Pu1Typed.get('M4').answers[0],'bath');
assert.equal(unit8Pu1Typed.get('F2').sentence,'I sleep in my bed in my kitchen.');
assert.equal(unit8Pu1Typed.get('F22').wrongIndex,5);
assert.equal(unit8Pu1Typed.get('M20').sentences[0],'I use a ___ to call my Grandma.');
assert.equal(unit8Pu1Typed.has('F25'),false);
assert.equal(unit8Pu1Typed.get('F26').sentence,'I use the rug to call my Grandpa.');
assert.ok(content.buildPool('PU1',8,95).entries.every(e=>e.item.unit!=='8'||Number(e.item.page)<=95),'later Unit 8 content must not leak into p.95');
console.log('PU1 Unit 8 approved exercise checks passed (76 typed boards, p100 complete).');
