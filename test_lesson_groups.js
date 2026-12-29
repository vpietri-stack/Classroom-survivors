'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { compile } = require('./scripts/build-lesson-groups.cjs');
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
const clone = value => JSON.parse(JSON.stringify(value));
const oldPages = [['Think0','4','45'],['PU1','8','99'],['PU2','6','78'],['PU3','3','40']];

function curriculum(grouped) {
    let seed = 1;
    const scope = vm.createContext({
        Math:Object.assign(Object.create(Math), {
            random() { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }
        }),
        console, API_BASE_URL:'', document:{addEventListener(){}}, addEventListener(){},
        studentBoot:{grouped}, getCurrentSession:() => 21, localStorage:{getItem:() => null}
    });
    scope.window = scope;
    const run = file => vm.runInContext(read(file), scope, {filename:file});
    for (const file of ['sr_engine.js','teaching_content.js','phonics_content.js','content_phonics1.js']) run(file);
    if (!grouped) {
        for (const file of ['translations.js','content_pu1.js','content_pu2.js','content_pu3.js',
            'content_think0.js','content_think1.js','content_think2.js','content_test.js']) run(file);
    }
    run('content_act3.js');
    run(grouped ? 'lesson_groups/index.js' : 'non_spelling_content.js');
    const get = name => vm.runInContext(name, scope);
    const game = read('game.js');
    vm.runInContext(game.slice(game.indexOf('function getSelectedContentBook'), game.indexOf('function showTranslation')), scope);
    return {scope, get, seed(n) {seed = n;}, content:get('TEACHING_CONTENT'), available:get('AVAILABLE_CONTENT')};
}

test('generated files match the original author inputs, including all dictionary entries', () => {
    const files = compile();
    for (const [name, data] of Object.entries(files))
        assert.ok(data === read('lesson_groups/' + name), name + ' is stale. Run node scripts/build-lesson-groups.cjs');
    const pin = require('node:crypto').createHash('sha256').update(files['index.js']).digest('base64');
    assert.ok(read('index.html').split('src="lesson_groups/index.js?')[1].split('>')[0].includes('integrity="sha256-' + pin + '"'));
    const full = curriculum(false), result = curriculum(true);
    result.scope.LessonIndex.install(Object.keys(result.scope.LessonIndex.hashes).map(book => JSON.parse(files[book+'.json'])));
    assert.deepEqual(clone(result.available),clone(full.available));
    assert.deepEqual(clone(result.content),clone(full.content));
    assert.deepEqual(clone(result.get('LOCAL_TRANSLATIONS')),clone(full.get('LOCAL_TRANSLATIONS')));
    console.log(Object.keys(full.get('LOCAL_TRANSLATIONS')).length, 'local translation keys');
});

function comparePlacement(env, selection, seed) {
    const {scope:s} = env;
    const [book, unit, page] = selection;
    s.selectedClassContent = {book, unit, page};
    const state = {vocab:{},sentences:{},sentencePairs:{}};
    s.authActiveUser = {book, unit, page, srState:state};
    const ordered = s.getSortedPagesForBook(book);
    const index = ordered.findIndex(p => p.unit === unit && p.page === page);
    assert.ok(index >= 0, selection.join('/'));
    const pages = ordered.slice(0,index+1);
    const info = {};
    for (const type of Object.keys(state)) {
        const pool = s.buildItemPool(pages,type).flatPool;
        info[type] = pool.map(item => [item.key,item.pageAbsIndex]);
        for (const [i,item] of pool.entries()) {
            if ((i + seed) % 5 === 0) continue;
            const due = i % 3 === 0;
            state[type][item.key] = {lastResult:due?'failure':'success', dueAfterSession:due?10:31, interval:8};
        }
    }
    env.seed(seed);
    const args = [book,unit,page];
    return clone({
        ordered, info, typedKeys:[...s.NonSpellingContent.typedSentenceKeys(pages)],
        words:s.getStudyContentSR(...args,'vocab',5),
        sentences:s.getStudyContentSR(...args,'sentences',5),
        mixed:s.NonSpellingContent.select(...args,5),
        pageOnly:s.NonSpellingContent.selectPage(...args,5),
        pairs:s.getStudySentencePairsSubRoundSR(...args,new Set(),false),
        game:s.getGameItemSR(...args,'vocab',new Set(),new Set()),
        board:s.getGameSentencePairsSR(...args,new Set(),new Set())
    });
}

test('a single book preserves earlier due items, hidden boundaries, bilingual prompts and seeded Study/Game order', () => {
    const full = curriculum(false);
    let checks = 0, prompts = 0;
    for (const book of Object.keys(full.available)) {
        const one = curriculum(true);
        if (one.scope.LessonIndex.hashes[book])
            one.scope.LessonIndex.install([JSON.parse(read('lesson_groups/' + book + '.json'))]);
        assert.deepEqual(clone(one.content[book]),clone(full.content[book]));
        assert.deepEqual(clone(one.available),clone(full.available));
        const placements = one.scope.getSortedPagesForBook(book).map(p => [book,p.unit,p.page]);
        for (const p of [...placements,...oldPages.filter(row => row[0] === book)]) {
            checks++;
            const before = comparePlacement(full,p,checks);
            const after = comparePlacement(one,p,checks);
            assert.deepEqual(after,before,p.join('/'));
            const entry = full.content[book]?.[p[1]]?.[p[2]];
            if (entry) JSON.stringify(entry, (k,v) => {
                if (typeof v === 'string') {
                    const zh = full.scope.getLocalTranslation(v);
                    if (zh) prompts++;
                    assert.equal(one.scope.getLocalTranslation(v),zh, p.join('/') + ' ' + v);
                }
                return v;
            });
        }
        full.scope.authActiveUser = full.scope.selectedClassContent = null;
    }
    console.log(checks, 'placements including',oldPages.length,'legacy boundaries and',prompts,'translated occurrences');
});
