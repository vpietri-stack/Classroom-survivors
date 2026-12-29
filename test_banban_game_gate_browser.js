'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const gameResume = require('./api/src/functions/shared/gameResumeCore');
const { fixture, profile } = require('./scripts/banban-browser-fixture.cjs');

test('disabled game stays inert, its outage cannot block other games, and Exit cancels a loading scene', async t => {
    let unblock;
    const held = new Promise(resolve => { unblock = resolve; });
    const requests = [], writes = [];
    let restoreScript, releaseScript;
    const { page, errors, url } = await fixture(t, async (route, u, req) => {
        requests.push(u.pathname);
        if (u.pathname.endsWith('/uno.js') && restoreScript) await restoreScript;
        if (u.pathname.endsWith('/tower_defense.js')) {
            await route.fulfill({status:503});
            return true;
        }
        if (u.pathname.endsWith('/gameResume')) {
            if (req.method() === 'GET') await route.fulfill({json:{enabled:true, version:0}});
            else {
                const { snapshot } = req.postDataJSON();
                writes.push(gameResume.validate(snapshot, 'pear'));
                await route.fulfill({json:{version:writes.length}});
            }
            return true;
        }
        if (u.pathname.endsWith('/saveAnalytics')) {
            const events = req.postDataJSON()?.events || [];
            await route.fulfill({json:{addedEventIds:events.map(e => e.eventId), duplicateEventIds:[]}});
            return true;
        }
        if (u.pathname.endsWith('/fx_slash_sheet.png')) await held;
    });
    t.after(unblock);
    await page.addInitScript(user => localStorage.setItem('savedUsers', JSON.stringify([user])), profile('pear'));
    await page.goto(url + '&td=0&3d=0');
    await page.locator('#profile-list').getByText('pear', {exact:true}).tap();
    await page.locator('#home-game-start').tap();
    const picker = page.locator('#gameSelectionOverlay'), td = page.locator('#towerDefenseBtn');
    await picker.waitFor();
    await td.scrollIntoViewIfNeeded();
    const box = await td.locator('.td-coming-soon').boundingBox();
    for (let i = 0; i < 4; i++) await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await td.evaluate(async b => {
        b.click();
        await triggerTowerDefense();
        await openPhaserGame(b, 'triggerTowerDefense');
    });
    assert.ok(await picker.isVisible());
    assert.ok(await td.isDisabled());
    assert.ok(await td.locator('.td-coming-soon').isVisible());
    // A stale launcher could flatten the label to text and enable the card.
    await td.evaluate(b => { b.disabled = false; b.textContent = b.textContent; applyTowerDefenseGate(); });
    assert.ok(await td.isDisabled());
    assert.ok(await td.locator('.td-coming-soon').isVisible());
    assert.equal(requests.some(path => /phaser\.min\.js$|\/sprites\/(vs|td)\/|\/(music|sfx)\//.test(path)), false);

    await page.locator('#vsGameBtn').tap();
    await page.locator('[onclick="startVsFromCharSelect()"]').tap();
    await page.locator('[onclick="startGameFromIntro()"]').tap();
    await page.locator('#vs-loading').waitFor();
    assert.ok(!requests.includes('/uno.js'));
    assert.ok(!requests.includes('/gomoku.js'));
    assert.equal(requests.some(path => /tower_defense\.js$|\/sprites\/td\//.test(path)), false);
    await page.locator('#vsExitBtn').tap();
    unblock();
    await picker.waitFor();
    assert.equal(await page.locator('#vs-loading').count(), 0);
    assert.ok(await td.isDisabled());
    const backedUp = page.waitForResponse(r => r.url().endsWith('/gameResume') && r.request().method() === 'POST');
    await page.locator('#gameSelectionOverlay [onclick*="triggerUno"]').tap();
    await page.waitForFunction(() => game.scene.isActive('UnoScene'));
    await backedUp;
    assert.equal(writes[0]?.game, 'uno', 'the first deal backup must be restorable');
    assert.equal(await page.evaluate(() => game.scene.isActive('MainScene')), false);

    // A delayed restore is still just a choice. Back must keep the saved
    // turn available, without playing a deal underneath Home.
    const run = writes[0].runId;
    await page.reload();
    await page.locator('#profile-list').getByText('pear', {exact:true}).tap();
    await page.locator('#game-resume-button').waitFor();
    await page.locator('#home-game-start').tap();
    await page.locator('#game-resume-new').tap();
    restoreScript = new Promise(resolve => { releaseScript = resolve; });
    try {
        const requested = page.waitForRequest(req => new URL(req.url()).pathname === '/uno.js');
        await page.locator('#game-resume-selection-button').tap();
        await requested;
        await page.locator('[onclick="goBackFromGameSelection()"]').tap();
    } finally { releaseScript(); }
    await page.waitForFunction(() => typeof UnoScene !== 'undefined');
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    assert.ok(await page.locator('#home-game-start').isVisible());
    assert.ok(await page.evaluate(() => !GameRecovery.active() && !game));
    await page.locator('#game-resume-button').tap();
    await page.waitForFunction(() => game?.scene?.isActive('UnoScene'));
    assert.equal(await page.evaluate(() => GameRecovery.runId()), run);
    assert.equal(requests.filter(path => path === '/vampire_survivors.js').length, 1);
    assert.deepEqual(errors, []);
});

test('UNO starts without the other scene, retries an empty response and deals once', async t => {
    const scripts = [];
    let empty = true;
    const { page, url, errors } = await fixture(t, async (route, u, req) => {
        if (['/gomoku.js','/uno.js','/vampire_survivors.js','/tower_defense.js','/phaser.min.js'].includes(u.pathname))
            scripts.push(u.pathname);
        if (empty && u.pathname === '/uno.js') {
            await route.fulfill({status:200, contentType:'text/javascript', body:''});
            return true;
        }
        if (u.pathname.endsWith('/saveAnalytics')) {
            const events = req.postDataJSON()?.events || [];
            await route.fulfill({json:{addedEventIds:events.map(e => e.eventId), duplicateEventIds:[]}});
            return true;
        }
    });
    await page.addInitScript(data => localStorage.setItem('savedUsers', JSON.stringify([data])), profile('pear'));
    await page.goto(url);
    await page.locator('#profile-list').getByText('pear', {exact:true}).tap();
    await page.locator('#home-game-start').tap();
    const uno = page.locator('#gameSelectionOverlay [onclick*="triggerUno"]');
    await page.evaluate(() => {
        const register = registerScene;
        window.createdScenes = [];
        registerScene = Scene => {
            const create = Scene.prototype.create;
            Scene.prototype.create = function (...args) {
                createdScenes.push(Scene.name);
                return create.apply(this, args);
            };
            register(Scene);
        };
    });
    await uno.tap();
    await page.waitForFunction(() => document.querySelector('#gameSelectionOverlay [data-game-label]:enabled'));
    empty = false;
    await uno.tap();
    // Wait through the animated deal, beyond the fixture's navigation budget.
    await page.waitForFunction(() => game?.scene?.getScene('UnoScene')?.discard?.length, null, {timeout:30000});
    assert.deepEqual(scripts, ['/phaser.min.js','/uno.js','/uno.js']);
    assert.deepEqual(await page.evaluate(() => createdScenes), ['UnoScene']);
    await page.locator('[onclick="exitUnoGame()"]').tap();
    await page.locator('#vsGameBtn').tap();
    await page.locator('[onclick="startVsFromCharSelect()"]').tap();
    await page.locator('[onclick="startGameFromIntro()"]').tap();
    await page.waitForFunction(() => game.scene.getScene('MainScene')?.player && !game.scene.isActive('UnoScene'));
    assert.deepEqual(await page.evaluate(() => createdScenes), ['UnoScene', 'MainScene']);
    assert.deepEqual(errors, []);
});

test('stalled game sounds leave room for a lesson clip and yield their slots on timeout', async t => {
    const { page, url, errors } = await fixture(t);
    await page.goto(url);
    await page.waitForFunction(() => !!window.AssetCache);
    await page.clock.install();
    const state = await page.evaluate(async () => {
        const original = window.fetch;
        window.startedSamples = window.timedOutSamples = 0;
        window.fetch = async (url, options) => {
            if (String(url).includes('/sfx/probe-') && ++startedSamples <= 3) {
                // Headers arrived but no response body. The deadline must
                // cover the body, not just time to the first byte.
                return {ok:true, blob:() => new Promise((resolve, reject) =>
                    options.signal.addEventListener('abort', () => {
                        ++timedOutSamples;
                        reject(new Error('timed out'));
                    }, {once:true}))};
            }
            if (String(url).includes('/probe-')) return new Response('fixture');
            return original(url, options);
        };
        window.done = null;
        Promise.all([1,2,3,4,5].map(i => AssetCache.getBlobUrl('sfx/probe-' + i + '.mp3')))
            .then(results => { window.done = results.filter(Boolean).length; });
        return !!(await AssetCache.getBlobUrl('audio_mp3/probe-word.mp3'));
    });
    assert.ok(state, 'other lesson media should resolve immediately');
    await page.waitForFunction(() => startedSamples >= 3);
    const initial = await page.evaluate(() => startedSamples);
    await page.clock.fastForward(46000);
    const timedOut = await page.evaluate(() => timedOutSamples);
    assert.deepEqual({initial, timedOut}, {initial:3, timedOut:3});
    await page.waitForFunction(() => window.done === 2);
    // Recheck ownership just before a queued download gets the connection.
    const skipped = await page.evaluate(async () => {
        const before = startedSamples;
        const path = 'sfx/probe-late.mp3';
        const cancelled = await AssetCache.getBlobUrl(path, {current:() => false});
        const after = startedSamples;
        const retry = await AssetCache.getBlobUrl(path, {current:() => true});
        return [cancelled, after - before, !!retry, startedSamples - after];
    });
    assert.deepEqual(skipped, [null, 0, true, 1]);
    assert.deepEqual(errors, []);
});

test('Back, re-entry and another choice supersede late scripts without auto-starting an earlier scene', async t => {
    let unblock;
    const held = new Promise(resolve => { unblock = resolve; });
    const paths = [];
    const {page, url, errors} = await fixture(t, async (route, u) => {
        paths.push(u.pathname);
        if (u.pathname === '/phaser.min.js') await held;
    });
    await page.addInitScript(data => localStorage.setItem('savedUsers', JSON.stringify([data])), profile('pear'));
    await page.goto(url + '&td=0&3d=0');
    await page.locator('#profile-list').getByText('pear', {exact:true}).tap();
    const open = page.locator('#home-game-start');
    const uno = page.locator('#gameSelectionOverlay [onclick*="triggerUno"]');
    await open.tap();
    try {
        const requested = page.waitForRequest(req => new URL(req.url()).pathname === '/phaser.min.js');
        await uno.tap();
        await requested;
        await page.locator('[onclick="goBackFromGameSelection()"]').tap();
        await open.tap();
        assert.ok(await uno.isEnabled());
        await page.locator('#vsGameBtn').tap();
    } finally { unblock(); }
    await page.locator('#vsCharSelect').waitFor();
    assert.equal(paths.filter(p => p === '/phaser.min.js').length, 1);
    assert.equal(paths.includes('/uno.js'), false);
    await page.evaluate(() => {
        window.vsStarts = 0;
        const preload = MainScene.prototype.preload;
        MainScene.prototype.preload = function () { vsStarts++; return preload.call(this); };
    });
    await page.locator('#vsCharSelect button[onclick*="gameSelectionOverlay"]').tap();
    await uno.tap();
    await page.waitForFunction(() => game?.scene?.isActive('UnoScene'));
    assert.equal(await page.evaluate(() => vsStarts), 0);
    assert.equal(paths.filter(p => p === '/uno.js').length, 1);
    assert.deepEqual(errors, []);
});

test('Gomoku retries independently without Phaser or the other games’ media', async t => {
    const paths = [];
    let failed = false;
    const {page, url, errors} = await fixture(t, async (route, u) => {
        paths.push(u.pathname);
        if (u.pathname === '/gomoku.js' && !failed) {
            failed = true;
            await route.fulfill({status:503});
            return true;
        }
    });
    await page.addInitScript(data => localStorage.setItem('savedUsers', JSON.stringify([data])), profile('pear'));
    await page.goto(url + '&td=0&3d=0');
    await page.locator('#profile-list').getByText('pear', {exact:true}).tap();
    await page.locator('#home-game-start').tap();
    const pick = page.locator('#gomokuGameBtn');
    await pick.waitFor();
    assert.equal(failed, false);
    await pick.tap();
    await page.locator('#gomokuGameBtn[data-game-label]:enabled').waitFor();
    await pick.tap();
    await page.locator('#gomokuModeSelectionOverlay [onclick*="speed"]').tap();
    await page.waitForFunction(() => gomokuGameActive);
    assert.equal(paths.filter(p => p === '/gomoku.js').length, 2);
    assert.deepEqual(paths.filter(p => /phaser\.min|vampire_survivors|uno\.js|tower_defense|\/sprites\/(td|vs)\/|\/(sfx|music)\//.test(p)), []);
    assert.deepEqual(errors, []);
});

test('Survivors exits during delayed effects and re-enters with samples or the no-audio fallback', async t => {
    let release;
    const hold = new Promise(resolve => { release = resolve; });
    let ready;
    const waiting = new Promise(resolve => { ready = resolve; });
    const paths = [];
    const {page, url, errors} = await fixture(t, async (route, u) => {
        if (!u.pathname.startsWith('/sfx/')) return;
        paths.push(u.pathname);
        if (paths.length === 3) ready();
        await hold;
    });
    await page.addInitScript(data => localStorage.setItem('savedUsers', JSON.stringify([data])), profile('pear'));
    await page.goto(url + '&td=0&3d=0');
    await page.locator('#profile-list').getByText('pear', {exact:true}).tap();
    await page.locator('#home-game-start').tap();
    async function start() {
        await page.locator('#vsGameBtn').tap();
        await page.locator('[onclick="startVsFromCharSelect()"]').tap();
        await page.locator('[onclick="startGameFromIntro()"]').tap();
        await page.waitForFunction(() => game?.scene?.isActive('MainScene'));
    }
    try {
        await start();
        const hasAudio = await page.evaluate(() => !!(window.AudioContext || window.webkitAudioContext));
        if (!hasAudio) {
            // Windows Playwright WebKit has no Web Audio implementation.
            // Verify that real play and Exit work without any sample requests.
            assert.equal(await page.evaluate(() => !!game.scene.getScene('MainScene').player), true);
            await page.locator('#vsExitBtn').tap();
            await page.locator('#gameSelectionOverlay').waitFor();
            await start();
            assert.equal(paths.length, 0);
            assert.deepEqual(errors, []);
            t.diagnostic('No Web Audio engine. Verified live play, Exit and re-entry without effects.');
            return;
        }
        await page.waitForFunction(() => Object.keys(_sfxBuffers).length === 11);
        // Wait for the three response bodies to be held before leaving.
        await Promise.race([waiting, page.waitForTimeout(4000)]);
        await page.locator('#vsExitBtn').tap();
        await page.locator('#gameSelectionOverlay').waitFor();
        assert.equal(paths.length, 3);
    } finally { release(); }
    await page.waitForFunction(() => !Object.values(_sfxBuffers).includes('loading'));
    assert.equal(paths.length, 3);
    await start();
    await page.waitForFunction(() => Object.values(_sfxBuffers).filter(b => b && b !== 'loading').length === 11,
        null, {timeout:16000});
    assert.equal(new Set(paths).size, 11);
    assert.equal(paths.length, 11);
    assert.deepEqual(errors, []);
});

test('a missing optional texture can load late on a fresh second play', async t => {
    let retry = false, unblock;
    const hold = new Promise(resolve => { unblock = resolve; });
    const {page, url, errors} = await fixture(t, async (route, u) => {
        if (!u.pathname.endsWith('/fx_slash_sheet.png')) return;
        if (retry) { await hold; return; }
        await route.fulfill({status:503});
        return true;
    });
    await page.addInitScript(data => localStorage.setItem('savedUsers', JSON.stringify([data])), profile('pear'));
    await page.goto(url + '&td=0&3d=0');
    await page.locator('#profile-list').getByText('pear', {exact:true}).tap();
    await page.locator('#home-game-start').tap();
    const start = async () => {
        await page.locator('#vsGameBtn').tap();
        await page.locator('[onclick="startVsFromCharSelect()"]').tap();
        await page.locator('[onclick="startGameFromIntro()"]').tap();
    };
    await start();
    await page.waitForFunction(() => game?.scene?.isActive('MainScene'));
    await page.locator('#vsExitBtn').tap();
    retry = true;
    try {
        await start();
        await page.locator('#vs-loading').waitFor();
        await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
        assert.deepEqual(errors, []);
    } finally { unblock(); }
    await page.waitForFunction(() => game?.scene?.isActive('MainScene'));
    assert.equal(await page.locator('#vs-loading').count(), 0);
    assert.deepEqual(errors, []);
});
