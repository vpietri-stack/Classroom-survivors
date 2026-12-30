'use strict';
const assert = require('assert/strict');
const { chromium } = require('playwright-core');
const { pathToFileURL } = require('url');
const path = require('path');
const fs = require('fs');
const os = require('os');
const url = pathToFileURL(path.join(__dirname, 'index.html')).href + '?testMode=true&studentBook=PU3&studentUnit=9&studentPage=109';
let assertions = 0;
function ok(value, description) { assert.ok(value, description); assertions++; console.log('PASS: ' + description); }
async function click(page, selector) { await page.locator(selector).click(); }
async function type(page, text) { for (const letter of text) await click(page, '[data-letter="' + letter + '"]'); }
async function fillMissing(page, answers) {
    for (let i = 0; i < answers.length; i++) { await click(page, '[data-box="' + i + '"]'); await type(page, answers[i]); }
}
async function fillFix(page, index, text) {
    await click(page, '[data-word="' + index + '"]'); await click(page, '#bin'); await type(page, text);
}
async function waitBoard(page, index) { await page.waitForFunction(i => STUDY_STATE.currentNonSpellingIndex === i, index); }
(async () => {
    const browser = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true,
        args: ['--allow-file-access-from-files', '--disable-web-security'] });
    const errors = [];
    try {
        const page = await browser.newPage({ viewport: { width: 1102, height: 892 } });
        // No test traffic may reach either live or preview services/model hosts.
        await page.route(/^https?:/, route => route.abort());
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(url);
        await page.waitForFunction(() => window.NonSpellingFlow && window.NonSpellingWidget);
        await page.evaluate(() => {
            window.playTTS = () => {}; window.synthError = () => {}; window.playHappySound = () => {};
            window.SpeechStatus = { isReady: () => false };
            // This fixture exercises typed boards only, not the optional microphone gate.
            if (window.AdaptiveSpeech) AdaptiveSpeech.enabled = false;
            window.__savedRequests = [];
            apiFetch = async (url, options = {}) => {
                const body = options.body ? JSON.parse(options.body) : {};
                window.__savedRequests.push(body);
                return { ok: true, status: 200, json: async () => ({ success: true, addedEventIds: (body.events || []).map(e => e.eventId), duplicateEventIds: [], srSeq: body.srSeq }) };
            };
            authActiveUser = { id: 'non-spelling-test', role: 'student', sessionCount: 3, srState: { vocab: {}, sentences: {}, sentencePairs: {} }, targets: [] };
            isTestMode = false;
            selectedClassContent = { book: 'PU3', unit: '9', page: '109' };
            selectedStudent = 'Preview Test';
            initStudyMode();
            window.__initialTypes = STUDY_STATE.nonSpellingExercises.map(e => e.type);
            const pool = NonSpellingContent.buildPool('PU3', '9', '109').entries.map(e => e.item);
            window.__fixtureBoards = [pool.find(e => e.id === 'M1'), pool.find(e => e.id === 'F1'), pool.find(e => e.type === 'sentence-scramble'), pool.find(e => e.type === 'sentence-match'), pool.find(e => e.id === 'M2')];
            STUDY_STATE.nonSpellingExercises = window.__fixtureBoards;
            startRoundE();
        });
        ok(await page.evaluate(() => STUDY_STATE.words.length === 5 && new Set(window.__initialTypes).size >= 3), 'real Study init keeps five vocabulary words and selects a varied Round D');
        ok(await page.locator('#study-progress-indicator > *').count() === 4, 'mixed Study uses four progress markers');
        await click(page, '#check');
        ok(await page.evaluate(() => srStudyResults.length === 0), 'empty checks do not record SR outcomes');
        await fillMissing(page, ['after', 'before']); await click(page, '#check');
        ok(await page.evaluate(() => srStudyResults[0].firstAttempt === false), 'first submitted mistake immediately records an SR failure');
        await page.waitForTimeout(3100);
        ok(await page.evaluate(() => NonSpellingWidget.getState().input.every(value => value === '')), 'wrong missing-word board resets all blanks in the real app');
        await fillMissing(page, ['before', 'after']); await click(page, '#check');
        await waitBoard(page, 1);
        ok(await page.evaluate(() => srStudyResults.length === 1 && !srStudyResults[0].firstAttempt), 'retry success keeps the original failure without duplicate SR records');
        await fillFix(page, 0, 'before'); await click(page, '#check');
        ok(await page.locator('#bin.word-wrong').count() === 1 && await page.locator('.nse-answer.spelling-correct').count() === 1, 'real find/fix separates word-selection and spelling results');
        await click(page, '#clear'); await fillFix(page, 4, 'befor'); await click(page, '#check');
        await page.waitForTimeout(950);
        ok(!(await page.locator('#bin-label').isVisible()) && await page.locator('.letter.wrong').count() === 1, 'bin celebration remains independent when replacement spelling is wrong');
        await click(page, '#clear'); await fillFix(page, 4, 'before'); await click(page, '#check');
        await waitBoard(page, 2);
        const sentence = await page.evaluate(() => STUDY_STATE.sentences[0]);
        for (const word of (Array.isArray(sentence) ? sentence[0] : sentence).split(' ')) {
            await page.locator('#sentence-word-bank .study-word-tile').filter({ hasText: new RegExp('^' + word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$') }).first().click();
        }
        await page.evaluate(() => checkRoundE()); await waitBoard(page, 3);
        ok(await page.locator('.sentence-b-slot').count() === 3, 'one mixed matching board has three pairs');
        for (let i = 0; i < 3; i++) {
            await click(page, '.sentence-b-tile[data-correct-index="' + i + '"]');
            await click(page, '.sentence-b-slot[data-target-index="' + i + '"]');
        }
        await page.evaluate(() => checkRoundF()); await waitBoard(page, 4);
        ok(await page.evaluate(() => srStudyResults.filter(e => e.type === 'sentencePairs').length === 3), 'matching counts as one board while retaining three independent pair results');
        await fillMissing(page, ['before', 'after']); await click(page, '#check');
        await page.waitForFunction(() => STUDY_STATE.srFinalized && document.getElementById('study-title').textContent === 'Session Complete');
        ok(await page.evaluate(() => STUDY_STATE.currentNonSpellingIndex === 5), 'five mixed boards complete Study without a separate matching round');
        ok(await page.evaluate(() => authActiveUser.srState.sentences[window.__fixtureBoards[0].key].lastResult === 'failure'), 'completion stores the new exercise SR failure through the real finalizer');
        ok(await page.evaluate(() => window.__savedRequests.some(body => body.srDelta && body.srState.sentences[window.__fixtureBoards[0].key])), 'new exercise outcomes ride the existing SR delta wire payload');
        // Observe a failure, leave Study, and prove that a later widget cannot be reset by the old timer.
        await page.evaluate(() => { initStudyMode(); STUDY_STATE.nonSpellingExercises = [window.__fixtureBoards[0]]; startRoundE(); });
        await fillMissing(page, ['after', 'before']); await click(page, '#check');
        const sessionsBefore = await page.evaluate(() => authActiveUser.sessionCount);
        await page.evaluate(() => exitStudyMode());
        ok(await page.evaluate(() => !NonSpellingWidget.isActive() && authActiveUser.srState.sentences[window.__fixtureBoards[0].key].lastResult === 'failure'), 'exit cancels the widget and keeps observed failure progress');
        ok(await page.evaluate(() => authActiveUser.sessionCount) === sessionsBefore, 'partial Study does not advance the session counter');
        await page.evaluate(() => { initStudyMode(); STUDY_STATE.nonSpellingExercises = [window.__fixtureBoards[0]]; startRoundE(); });
        await type(page, 'b'); await page.waitForTimeout(3100);
        ok(await page.evaluate(() => NonSpellingWidget.getState().input[0] === 'b'), 'old reveal timers cannot clear a new Study draft');
        await page.evaluate(() => {
            exitStudyMode();
            window.__rewards = [];
            completeGomokuMove = success => window.__rewards.push(success);
            window.__forcePilot = id => {
                srInSessionFailures.clear(); srInSessionSuccesses.clear();
                const srState = { vocab: {}, sentences: {}, sentencePairs: {} };
                const entries = NonSpellingContent.buildPool('PU3', '9', '109').entries;
                for (const e of entries) {
                    for (const key of e.item.pairs ? e.item.pairs.map(itemKey) : [e.key]) srState[e.item.srType][key] = { dueAfterSession: 999, lastResult: 'success' };
                }
                // Random board grouping can omit leftover pairs. Cool every raw
                // pair as well so regrouping cannot introduce a fresh board.
                for (const pages of Object.values(TEACHING_CONTENT.PU3)) {
                    for (const content of Object.values(pages)) {
                        for (const pair of content.sentencePairs || []) srState.sentencePairs[itemKey(pair)] = { dueAfterSession: 999, lastResult: 'success' };
                    }
                }
                const chosen = entries.find(e => e.item.id === id && e.item.unit === '9' && e.item.page === '109').item;
                srState.sentences[chosen.key] = { dueAfterSession: 0, lastResult: 'failure' };
                authActiveUser.srState = srState;
                startMiniGame('scramble', 'gomoku');
            };
            window.__forcePilot('M1');
        });
        ok(await page.locator('#grammarGame.nse-typed').isVisible(), 'normal game challenge dispatch selects a new typed exercise');
        await fillMissing(page, ['before', 'after']); await click(page, '#check');
        ok(await page.locator('#next').textContent() === 'CONTINUE!', 'Gomoku uses its normal continue action');
        await page.locator('#next').click({ force: true });
        ok(await page.evaluate(() => window.__rewards.length === 1 && window.__rewards[0] && !NonSpellingWidget.isActive()), 'typed success reaches the real claimReward bridge and cleans up the widget');
        await page.setViewportSize({ width: 319, height: 892 });
        await page.evaluate(() => { document.body.classList.add('kid-friendly'); window.__forcePilot('F1'); });
        await fillFix(page, 0, 'before'); await click(page, '#check');
        ok(!(await page.locator('#result-action').isVisible()), 'a wrong game answer does not offer a reward');
        await click(page, '#clear'); await fillFix(page, 4, 'before'); await click(page, '#check');
        ok(await page.evaluate(() => srGameResults.some(e => e.key.includes(':f1') && !e.firstAttempt)), 'game retry preserves its first failed SR result');
        const screenshots = path.join(os.tmpdir(), 'classroom-non-spelling-integrated'); fs.mkdirSync(screenshots, { recursive: true });
        await page.waitForTimeout(950); await page.screenshot({ path: path.join(screenshots, 'phone-game-fix.png'), fullPage: true });
        ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'real app typed challenge fits a 319px phone');
        await page.locator('#next').click({ force: true });
        ok(await page.evaluate(() => window.__rewards.length === 2 && !document.getElementById('exercise-widget')), 'second typed challenge resumes the game without leaking controls');
        await page.evaluate(() => { startGrammarGame('I washed my hands before I ate lunch.'); });
        ok(await page.locator('#sentence-container').isVisible() && await page.locator('#grammar-actions').isVisible(), 'legacy grammar UI is restored after typed challenges');
        const approved = await page.evaluate(() => {
            // PU3 Unit 8 P98 boards move to P99; Unit 7 pp86–87 share p86.
            const items = [['1', '7'], ['1', '9'], ['1', '11'], ['1', '14'], ['1', '16'], ['2', '19'], ['2', '21'], ['2', '23'], ['2', '28'], ['3', '31'], ['3', '33'], ['3', '35'], ['3', '36'], ['3', '40'], ['4', '45'], ['4', '47'], ['4', '48'], ['4', '54'], ['5', '57'], ['5', '59'], ['5', '60'], ['5', '62'], ['6', '69'], ['6', '71'], ['6', '72'], ['7', '83'], ['7', '85'], ['7', '86'], ['8', '95'], ['8', '97'], ['8', '99'], ['9', '107'], ['9', '110'], ['9', '111']].flatMap(([unit, page]) =>
                TEACHING_CONTENT.PU3[unit][page].nonSpellingExercises.filter(e => e.id).map(e => ({ ...e, book: 'PU3', unit, page })));
            for (const [unit, pages] of [['1', ['7', '9', '10', '16']], ['2', ['19', '21', '22', '24']], ['3', ['31', '33', '40']], ['4', ['45', '46', '47', '54']], ['5', ['57', '60', '62']], ['6', ['69', '71', '72', '74', '81']], ['7', ['83', '85', '87']], ['8', ['95', '96', '97', '98', '104']], ['9', ['107', '109', '116', '119']]]) {
                for (const page of pages) items.push(...TEACHING_CONTENT.PU2[unit][page].nonSpellingExercises.filter(e => e.id).map(e => ({ ...e, book: 'PU2', unit, page })));
            }
            // Keep this real-browser sweep bounded to exercise pages touched by
            // the current batch; the broader selector regression covers legacy pools.
            const affectedPages = new Set(['PU2|8|95', 'PU3|8|99', 'PU2|2|24', 'PU2|6|69', 'PU2|6|71', 'PU2|6|72', 'PU2|6|74']);
            const affected = items.filter(item => affectedPages.has([item.book, item.unit, item.page].join('|')));
            // Smoke-test representative relocated boards from the paired releases.
            for (const [unit, page] of [['4', '48'], ['5', '60'], ['6', '72'], ['7', '86']]) {
                const relocated = items.find(item => item.book === 'PU3' && item.unit === unit && item.page === page);
                if (!relocated) throw new Error('Missing reassigned board for PU3 ' + unit + ':' + page);
                affected.push(relocated);
            }
            // Retain the contraction rendering regression's two established fixtures.
            affected.push(...items.filter(item => item.book === 'PU3' && item.unit === '8' && item.page === '97' && ['M5', 'M6'].includes(item.id)));
            // Retain the hinted-initial keyboard regression's fixture as well.
            const hintedFixture = items.find(item => item.book === 'PU3' && item.unit === '4' && item.page === '47' && item.id === 'M1');
            if (!hintedFixture) throw new Error('Missing PU3 P47 locked-initial fixture');
            affected.push(hintedFixture);
            for (const [unit, id] of [['4', 'M12'], ['3', 'F28'], ['1', 'M19']]) {
                const regressionFixture = items.find(item => item.book === 'PU3' && item.unit === unit && item.id === id);
                if (regressionFixture) affected.push(regressionFixture);
            }
            if (!affected.some(item => item.book === 'PU3' && item.unit === '8' && item.page === '99')) {
                throw new Error('PU3 Unit 8 page 99 must contribute browser-tested exercises');
            }
            const host = document.querySelector('#grammarGame .minigame-container');
            host.replaceChildren();
            document.getElementById('grammarGame').classList.add('nse-typed');
            return affected;
        });
        const translationCoverage = await page.evaluate(() => ['110', '111'].map(page => {
            const data = TEACHING_CONTENT.PU3[9][page];
            return [...data.vocab, ...data.sentences].every(text => /[\u4e00-\u9fff]/u.test(getLocalTranslation(text)));
        }));
        ok(translationCoverage.every(Boolean), 'real app exact-key lookup translates every new Unit 9 vocabulary and scramble item');
        const p24Study = await page.evaluate(() => {
            const data = TEACHING_CONTENT.PU2[2][24];
            const additions = [...data.vocab.slice(4), ...data.sentences.slice(3)];
            return additions.map(text => [text, getLocalTranslation(text)]);
        });
        assert.deepEqual(p24Study.map(([text]) => text), ["exercise","bones","muscles","sweat","skin","Before we do exercise, we must warm up.","We must put on sun cream when we play outside."]);
        ok(p24Study.every(([, zh]) => /[一-鿿]/u.test(zh)), "PU2 p24 exact-key lookups show the new Study translations");
        for (const item of approved) {
            await page.evaluate(item => {
                NonSpellingWidget.mount(document.querySelector('#grammarGame .minigame-container'), item, { presentation: 'game', onCheck() {}, onNext() {} });
            }, item);
            const enter = async answer => {
                // Exercise both physical typing and the on-screen apostrophe key.
                if (item.id === 'M20' || item.id === 'F21' || (item.book === 'PU2' && item.unit === '2' && item.page === '24' && ['before-football', 'help-you-move', 'tennis'].includes(item.id))) await type(page, answer);
                else await page.keyboard.type(answer);
            };
            if (item.answers) {
                for (const [index, answer] of item.answers.entries()) {
                    await click(page, '[data-box="' + index + '"]');
                    await enter(answer.slice((item.prefixes || [])[index]?.length || 0));
                }
            } else {
                const index = Number.isInteger(item.wrongIndex) ? item.wrongIndex : item.sentence.split(' ').findIndex(word => word.replace(/[.,!?]+$/, '').toLowerCase() === item.wrongWord);
                await click(page, '[data-word="' + index + '"]');
                await click(page, '#bin');
                await enter(item.answer);
            }
            await click(page, '#check');
            ok(await page.evaluate(() => NonSpellingWidget.getState().solved), 'approved ' + item.book + ' Unit ' + item.unit + ' ' + item.id + ' solves through the real widget');
            ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Unit ' + item.unit + ' ' + item.id + ' fits the 319px phone');
        }
        for (const presentation of ['study', 'game']) {
            for (const id of ['M5', 'M6']) {
                const item = approved.find(e => e.unit === '8' && e.id === id);
                await page.evaluate(({ item, presentation }) => {
                    document.getElementById('studyModeOverlay').classList.toggle('hidden', presentation !== 'study');
                    document.getElementById('grammarGame').classList.toggle('hidden', presentation === 'study');
                    const host = presentation === 'study' ? document.getElementById('study-game-area') : document.querySelector('#grammarGame .minigame-container');
                    NonSpellingWidget.mount(host, item, { presentation, onCheck() {}, onNext() {} });
                }, { item, presentation });
                ok(await page.locator('.nse-contraction').count() === 2, presentation + ' ' + id + ' attaches both contraction blanks');
                ok(await page.locator('.nse-contraction').evaluateAll(groups => groups.every(group => {
                    const [pronoun, box] = group.children;
                    const a = pronoun.getBoundingClientRect(), b = box.getBoundingClientRect();
                    return Math.abs(b.left - a.right - 2) < 1 && a.top < b.bottom && b.top < a.bottom;
                })), presentation + ' ' + id + ' keeps each pronoun beside its ending');
                await fillMissing(page, item.answers);
                await click(page, '#check');
                ok(await page.evaluate(() => NonSpellingWidget.getState().solved), presentation + ' ' + id + ' accepts apostrophe endings from on-screen keys');
                ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), presentation + ' contraction board fits 319px');
                await page.screenshot({ path: path.join(screenshots, 'phone-' + presentation + '-contraction-' + id + '.png'), fullPage: true });
            }
        }
        const hinted = approved.find(e => e.book === 'PU3' && e.unit === '4' && e.page === '47' && e.id === 'M1');
        for (const presentation of ['study', 'game']) {
            await page.evaluate(({ item, presentation }) => {
                document.getElementById('studyModeOverlay').classList.toggle('hidden', presentation !== 'study');
                document.getElementById('grammarGame').classList.toggle('hidden', presentation === 'study');
                const host = presentation === 'study' ? document.getElementById('study-game-area') : document.querySelector('#grammarGame .minigame-container');
                NonSpellingWidget.mount(host, item, { presentation, onCheck() {}, onNext() {} });
            }, { item: hinted, presentation });
            ok(await page.evaluate(() => NonSpellingWidget.getState().input.join(',') === 'b,b'), presentation + ' starts with both locked initials');
            ok(await page.locator('[data-letter="b"]').count() === 0, presentation + ' keyboard excludes the prefilled b');
            await click(page, '#check');
            ok(await page.evaluate(() => !NonSpellingWidget.getState().locked), presentation + ' initials alone are not a submitted answer');
            await page.keyboard.press('Backspace');
            ok(await page.evaluate(() => NonSpellingWidget.getState().input[0] === 'b'), presentation + ' backspace preserves the initial');
            await type(page, 'ae'); await page.keyboard.press('Backspace');
            await click(page, '#clear');
            ok(await page.evaluate(() => NonSpellingWidget.getState().input.join(',') === 'b,b'), presentation + ' CLEAR restores both initials');
            await type(page, 'aa'); await click(page, '[data-box="1"]'); await type(page, 'aa'); await click(page, '#check');
            ok(await page.locator('.nse-prefilled.wrong').count() === 0 && await page.locator('.letter.wrong').count() > 0, presentation + ' wrong feedback grades only entered letters');
            await page.waitForTimeout(3100);
            ok(await page.evaluate(() => NonSpellingWidget.getState().input.join(',') === 'b,b'), presentation + ' retry reset preserves both initials');
            await click(page, '[data-box="0"]'); await type(page, 'eautiful');
            await click(page, '[data-box="1"]'); await type(page, 'eautifully');
            await page.screenshot({ path: path.join(screenshots, 'phone-' + presentation + '-prefix.png'), fullPage: true });
            await click(page, '#check');
            ok(await page.evaluate(() => NonSpellingWidget.getState().solved), presentation + ' suffix-only entry solves full words');
        }
        await page.evaluate(item => {
            NonSpellingWidget.mount(document.querySelector('#grammarGame .minigame-container'), item, { presentation: 'game', onCheck() {}, onNext() {} });
        }, approved.find(e => e.book === 'PU3' && e.unit === '4' && e.page === '48' && e.id === 'M12'));
        ok(await page.locator('[data-letter="c"]').count() === 1, 'catch retains c for its second occurrence');
        const repeatedArticle = approved.find(e => e.unit === '3' && e.id === 'F28');
        await page.evaluate(item => {
            NonSpellingWidget.mount(document.querySelector('#grammarGame .minigame-container'), item, { presentation: 'game', onCheck() {}, onNext() {} });
        }, repeatedArticle);
        await fillFix(page, 2, 'than'); await click(page, '#check');
        ok(await page.locator('#bin.word-wrong').count() === 1 && await page.locator('.nse-answer.spelling-correct').count() === 1, 'F28 rejects replacing an already-correct the while recognizing correct spelling');
        await click(page, '#clear'); await fillFix(page, repeatedArticle.wrongIndex, 'than'); await click(page, '#check');
        ok(await page.evaluate(() => NonSpellingWidget.getState().solved), 'F28 accepts only its intended final the');
        await page.evaluate(item => {
            NonSpellingWidget.mount(document.querySelector('#grammarGame .minigame-container'), item, { presentation: 'game', onCheck() {}, onNext() {} });
        }, approved.find(e => e.unit === '1' && e.id === 'M19'));
        await click(page, '[data-box="0"]');
        await page.keyboard.type('couldn');
        await page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: '’', bubbles: true })));
        await page.keyboard.type('t');
        ok(await page.evaluate(() => NonSpellingWidget.getState().input[0] === "couldn't"), 'smart apostrophe input uses the same contracted answer as the on-screen keyboard');
        await page.evaluate(() => NonSpellingWidget.destroy());
        const u6 = await page.evaluate(() => {
            const result = [];
            for (const pageNum of ['69', '71', '72', '78', '81']) {
                const content = TEACHING_CONTENT.PU2[6][pageNum];
                const translated = [...content.vocab, ...(content.sentences || [])]
                    .every(word => /\p{Script=Han}/u.test(getLocalTranslation(word)));
                authActiveUser = { id: 'pu2-u6-test', role: 'student', book:'PU2', unit:'6', page:pageNum,
                    sessionCount: 0, srState: { vocab: {}, sentences: {}, sentencePairs: {} }, targets: [] };
                selectedClassContent = { book:'PU2', unit:'6', page:pageNum };
                initStudyMode();
                result.push([pageNum, STUDY_STATE.active, STUDY_STATE.words.length, STUDY_STATE.nonSpellingExercises.length, translated]);
                exitStudyMode();
            }
            return result;
        });
        for (const [p, active, words, boards, translated] of u6) {
            ok(active && words === 5 && boards === 5, 'PU2 Unit 6 page ' + p + ' starts real Study with vocabulary and exercises');
            ok(translated, 'PU2 Unit 6 page ' + p + ' has Simplified Chinese vocabulary and scramble translations');
        }
        const m4 = await page.evaluate(() => TEACHING_CONTENT.PU3['2']['19'].nonSpellingExercises.find(e => e.id === 'M4'));
        assert.ok(m4, 'PU3 Unit 2 M4 is in the approved curriculum');
        for (const [presentation, spelling, accepted] of [['study','yogurt',true], ['game','yoghurt',true], ['game','yogrt',false]]) {
            await page.evaluate(({item, presentation}) => {
                document.getElementById('studyModeOverlay').classList.toggle('hidden', presentation !== 'study');
                document.getElementById('grammarGame').classList.toggle('hidden', presentation !== 'game');
                const host = presentation === 'study' ? document.getElementById('study-game-area') : document.querySelector('#grammarGame .minigame-container');
                NonSpellingWidget.mount(host, item, { presentation, onCheck() {}, onNext() {} });
            }, { item: m4, presentation });
            await fillMissing(page, ['trawberries', spelling.slice(1)]);
            await click(page, '#check');
            ok(await page.evaluate(() => NonSpellingWidget.getState().solved) === accepted, presentation + ' grades ' + spelling + ' correctly');
            if (accepted) {
                ok(await page.locator('[data-box="1"].all-correct').textContent() === spelling && await page.locator('[data-box="1"] .wrong').count() === 0,
                    'accepted ' + spelling + ' stays visible with no incorrect letter markers');
            }
        }
        await page.evaluate(() => NonSpellingWidget.destroy());
        ok(errors.length === 0, 'no real-app browser script errors: ' + errors.join('; '));
        console.log(assertions + ' real-app integration checks passed.');
    } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
