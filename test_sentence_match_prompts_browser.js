'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { fixture, profile } = require('./scripts/banban-browser-fixture.cjs');

for (const mode of ['study', 'game']) {
    for (const retry of [false, true]) test(mode + ' credits swapped answers to identical prompts ' +
        (retry ? 'across partial check and retry' : 'on the first check'), async t => {
        const user = {...profile('pear'), book:'Think0', unit:'3', page:'30'};
        const { page, url, errors } = await fixture(t, async (route, u, request) => {
            if (u.pathname.endsWith('/login')) {
                await route.fulfill({json:{...user, fullName:'pear', token:'fixture'}});
                return true;
            }
            if (u.pathname.endsWith('/saveAnalytics')) {
                const events = request.postDataJSON()?.events || [];
                await route.fulfill({json:{addedEventIds:events.map(e => e.eventId), duplicateEventIds:[]}});
                return true;
            }
        });
        await page.addInitScript(data => localStorage.setItem('savedUsers', JSON.stringify([data])), user);
        if (mode === 'study') await page.addInitScript(() => {
            window.AudioContext = class { constructor() { throw new Error('Web Audio denied'); } };
        });
        await page.goto(url);
        await page.locator('#profile-list').getByText('pear', {exact:true}).tap();
        if (mode === 'game') {
            for (const q of ['#home-game-start', '[onclick="showGomokuModeSelection()"]',
                '[onclick="showGomokuDifficultySelection()"]', '[onclick="startGameWithDifficulty(\'hard\')"]'])
                await page.locator(q).tap();
        } else {
            await page.locator('#home-study-start').tap();
            await page.locator('#roundA-container button').first().waitFor();
        }
        const pairs = await page.evaluate(mode => {

            // Intentionally synthetic ambiguous prompts. The content audit removes
            // ambiguous family prompts from the authored page; this still checks
            // the fairness fallback with an identical visible stem.
            const pairs = [
                {a:"My favourite pet is", b:"a little rabbit."},
                {a:"My favourite pet is", b:"a brown puppy."},
                {a:"There are", b:"two boxes on the shelf."}
            ];
            const queue = queueExerciseEvent;
            window.matched = [];
            queueExerciseEvent = function (type, context, item, attempts) {
                if (type === 'sentenceMatch') matched.push({context, item, attempts});
                return queue.apply(this, arguments);
            };
            if (mode === 'game') startSentenceMatchGame(pairs);
            else {
                STUDY_STATE.nonSpellingExercises = [
                    {type:'sentence-match', pairs}, {type:'sentence-match', pairs: pairs.slice().reverse()}
                ];
                startRoundE();
            }
            return pairs;
        }, mode);
        assert.equal(pairs.length, 3);
        const prefix = mode === 'game' ? '.gm-sentence-b-' : '.sentence-b-';
        const button = mode === 'game' ? 'checkSentenceMatch' : 'checkRoundF';
        const check = () => page.locator('[onclick="' + button + '()"]').tap();
        async function place(row, tile) {
            await page.locator(prefix + 'tile[data-correct-index="' + tile + '"]').tap();
            await page.locator(prefix + 'slot[data-target-index="' + row + '"]').tap();
        }
        if (retry) {
            await place(0, 1);
            await check();
            const state = await page.evaluate(mode => {
                const data = document.getElementById('sentenceMatchGame').dataset;
                return mode === 'game' ? [JSON.parse(data.pairQueued), JSON.parse(data.pairAttempts)]
                    : [STUDY_STATE.pairQueued, STUDY_STATE.pairAttempts];
            }, mode);
            assert.deepEqual(state, [[false,true,false],[2,1,2]]);
            await page.locator(prefix + 'slot ' + prefix + 'tile').waitFor({state:'detached'});
        }
        for (const [row, tile] of [[0,1],[1,0],[2,2]]) await place(row, tile);
        // A rewritten label must not change credit or the SR key.
        if (retry) await page.locator(prefix + 'slot ' + prefix + 'tile').first().evaluate(el => el.innerHTML = '<font>翻译</font>');
        await check();
        const results = await page.evaluate(mode =>
            (mode === 'game' ? srGameResults : srStudyResults).filter(r => r.type === 'sentencePairs'), mode);
        const keys = pairs.map(p => (p.a.trim() + ' | ' + p.b.trim()).toLowerCase());
        assert.deepEqual(results.map(r => r.key).sort(), keys.slice().sort());
        for (const r of results) assert.equal(r.firstAttempt, !retry || r.key === keys[1]);
        const events = await page.evaluate(() => matched);
        assert.equal(events.length, 3);
        pairs.forEach(({a,b}, i) => {
            const item = 'A: ' + a + ' | B: ' + b;
            assert.deepEqual(events.find(e => e.item === item), {
                context:mode, item, attempts:retry && i !== 1 ? 2 : 1
            });
        });
        if (mode === 'study') {
            await page.waitForFunction(() => STUDY_STATE.currentNonSpellingIndex === 1);
            assert.equal(await page.evaluate(() => STUDY_STATE.sentencePairs[0].a), pairs[2].a);
        } else {
            await page.locator('#sentencematch-result-action button').waitFor();
            const state = await page.evaluate(() => [Array.from(srInSessionSuccesses), Array.from(srInSessionFailures)]);
            assert.deepEqual(state[0].sort(), keys.sort());
            assert.deepEqual(state[1], []);
        }
        assert.deepEqual(errors, []);
    });
}
