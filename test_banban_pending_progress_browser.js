'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { fixture, profile } = require('./scripts/banban-browser-fixture.cjs');

async function setup(t) {
    const posts = [], moves = [];
    const network = { save: true, move: false, profile: {} };
    const { page, url, errors } = await fixture(t, async (route, u, req) => {
        if (u.pathname.endsWith('/login')) {
            if (network.offline) { await route.abort(); return true; }
            const id = req.postDataJSON().login;
            await route.fulfill({json:{...profile(id), fullName:id, token:'fixture-' + id, ...network.profile}});
        } else if (u.pathname.endsWith('/saveAnalytics')) {
            const b = req.postDataJSON();
            posts.push(b);
            if (network.hold && b.srState) await network.hold;
            if (!network.save) await route.abort();
            else {
                const ids = b.events.map(e => e.eventId);
                const duplicate = network.alreadyApplied && b.srState;
                await route.fulfill({json:{
                    addedEventIds:duplicate ? [] : ids, duplicateEventIds:duplicate ? ids : [],
                    srSeq:network.fault === 'wrong' ? b.srSeq + 55 : network.fault === 'missing' ? undefined : b.srSeq,
                    srApplied:!!b.srState && !duplicate, sessionCount:network.serverCount
                }});
            }
        } else if (u.pathname.endsWith('/updateStudent')) {
            moves.push(req.postDataJSON());
            if (network.move) await route.fulfill({json:{success:true}});
            else await route.abort();
        } else return false;
        return true;
    });
    // Make the unload handler take its keepalive fallback, even without a network.
    await page.addInitScript(() => Object.defineProperty(navigator, 'sendBeacon', { value:() => false }));
    await page.goto(url);
    await page.evaluate(users => localStorage.setItem('savedUsers', JSON.stringify(users)), [profile('pear'), profile('plum')]);
    async function login(id = 'pear', beforeSignIn) {
        await page.reload();
        await page.waitForFunction(() => window.studentBoot.ready);
        if (beforeSignIn) beforeSignIn();
        await page.locator('#profile-list').getByText(id, {exact:true}).click();
        await page.getByText('Hello, ' + id + '!').waitFor();
        await page.evaluate(() => flushAnalytics({foreground:true}));
    }
    await login();
    return { page, network, errors, posts, moves, login };
}

test('a sibling login preserves a failed automatic advance for its owner', async t => {
    const { page, network, errors, moves, login } = await setup(t);
    const next = await page.evaluate(() => {
        const u = authActiveUser;
        const pages = getSortedPagesForBook(u.book);
        const last = pages.findIndex(p => p.unit === u.unit && p.page === u.page);
        const vocab = buildItemPool(pages.slice(0, last + 1), 'vocab').flatPool;
        u.srState = { vocab:Object.fromEntries(vocab.map(({key}) =>
            [key, {dueAfterSession:99, lastResult:'success'}])), sentences:{}, sentencePairs:{} };
        return checkAndAdvancePageIfAllOnCooldown() && u.page;
    });
    assert.equal(next, '98');
    await login('plum');
    assert.equal(moves.length, 1);
    network.move = true;
    await login();
    assert.deepEqual(moves.map(m => [m.studentId, m.fields.page]), [['pear',next], ['pear',next]]);
    assert.equal(await page.evaluate(() => authActiveUser.page), next);
    assert.deepEqual(errors, []);
});

test('legacy advances respect the owner and a teacher reassignment', async t => {
    const { page, network, moves, login } = await setup(t);
    await page.evaluate(() => localStorage.setItem('csPendingPageAdvance', JSON.stringify({
        studentId:'pear', book:'PU1', unit:'8', page:'98', from:{book:'PU1', unit:'8', page:'97'}
    })));
    await login('plum');
    assert.ok(await page.evaluate(() => localStorage.getItem('csPendingPageAdvance')));
    network.profile = {page:'95'};
    await login();
    assert.equal(await page.evaluate(() => authActiveUser.page), '95');
    assert.equal(await page.evaluate(() => localStorage.getItem('csPendingPageAdvance')), null);
    assert.deepEqual(moves, []);
});

function firstStudy(page) {
    return page.evaluate(async () => {
        const vocab = {};
        for (let i = 0; i < 900; i++) vocab['old-' + i] =
            {lastSession:1, interval:8, lastResult:'success', lapses:0, dueAfterSession:9};
        authActiveUser.sessionCount = 20;
        authActiveUser.srState = {vocab, sentences:{}, sentencePairs:{}};
        finalizeSession([{type:'vocab', key:'bridge', firstAttempt:false}], true, 'study-one');
        queueSessionEvent('study', {durationMs:180000});
        await flushAnalytics({foreground:true});
    });
}

test('after a restart only the pending changes overlay the fresh server profile', async t => {
    const { page, network, posts, errors, login } = await setup(t);
    network.save = false;
    await firstStudy(page);
    const first = posts.find(b => b.srState);
    assert.equal(first.srDelta, true);
    assert.deepEqual(Object.keys(first.srState.vocab), ['bridge']);
    network.profile = {sessionCount:20, srState:{vocab:{server:{interval:3}}}};
    await login('pear', () => { posts.length = 0; network.save = true; });
    const retry = posts.filter(b => b.srState).at(-1);
    assert.equal(retry.srDelta, true);
    assert.equal(retry.srSeq, first.srSeq);
    assert.equal(retry.srIncrementSeq, first.srSeq);
    assert.deepEqual(retry.srState, first.srState);
    assert.deepEqual(await page.evaluate(() => [authActiveUser.srState.vocab.server.interval,
        authActiveUser.srState.vocab.bridge.lastResult, authActiveUser.sessionCount]), [3, 'failure', 21]);
    assert.deepEqual(errors, []);
});

for (const offline of [false, true]) {
    test('a full snapshot from before the update survives ' + (offline ? 'offline reopening' : 'sign-in'), async t => {
        const { page, network, posts, errors, login } = await setup(t);
        const unchanged = { lastSession:3, interval:4, lastResult:'success' };
        const failed = { lastSession:10, interval:1, lastResult:'failure' };
        await page.evaluate(({unchanged, failed}) => {
            // The released client stored the entire profile without a session count.
            localStorage.setItem('csPendingSRState_pear', JSON.stringify({
                vocab:{ known:unchanged, bridge:failed }, sentences:{ line:failed }, sentencePairs:{ pair:failed }
            }));
            localStorage.setItem('csPendingSRIncrement_pear', '1');
            localStorage.setItem('csPendingSRSeq_pear', '202');
            localStorage.setItem('csAnalyticsQueue_pear', JSON.stringify([
                { type:'session', sessionType:'study', ownerId:'pear', eventId:'se_pre_update', data:{} }
            ]));
        }, {unchanged, failed});
        network.profile = {srSeq:201, sessionCount:10, srState:{
            vocab:{ known:unchanged, serverOnly:unchanged }, sentences:{ line:unchanged }, sentencePairs:{ other:unchanged }
        }};
        network.serverCount = 11;
        network.offline = offline;
        network.alreadyApplied = offline; // the first accepted upload lost its response
        await login('pear', () => { posts.length = 0; });
        if (offline) {
            assert.equal(await page.evaluate(() => authActiveUser.srState.vocab.bridge?.lastResult), 'failure');
            assert.ok(posts.every(b => !b.srState));
            network.offline = false;
            await page.evaluate(() => retryOfflineLogin());
            await page.evaluate(() => flushAnalytics({foreground:true}));
        }
        const sent = posts.filter(b => b.srState);
        assert.ok(sent.length);
        for (const b of sent) {
            assert.equal(b.srDelta, true);
            assert.equal(b.srSeq, 202);
            assert.equal(b.srIncrementSeq, 202);
            assert.deepEqual(b.srState, {vocab:{bridge:failed}, sentences:{line:failed}, sentencePairs:{pair:failed}});
        }
        assert.deepEqual(await page.evaluate(() => [authActiveUser.srState.vocab.bridge.lastResult,
            authActiveUser.srState.sentencePairs.other.lastResult, authActiveUser.sessionCount, srPendingSeq]),
            ['failure','success',11,0]);
        assert.deepEqual(errors, []);
    });
}

test('a newer server sequence supersedes an old delta without dropping unsent events', async t => {
    const { page, network, posts, login } = await setup(t);
    network.save = false;
    await firstStudy(page);
    const first = posts.find(b => b.srState);
    network.profile = {sessionCount:22, srSeq:first.srSeq + 200,
        srState:{vocab:{bridge:{lastResult:'success'}}}};
    await login('pear', () => { posts.length = 0; network.save = true; });
    assert.ok(posts.some(b => b.events.some(e => e.type === 'session')));
    assert.ok(posts.every(b => !b.srState && !b.incrementSession));
    assert.equal(await page.evaluate(() => authActiveUser.srState.vocab.bridge.lastResult), 'success');
});

for (const inFlight of [false, true]) {
    test('a second Study preserves an earlier ' + (inFlight ? 'in-flight' : 'offline') + ' result and increment ID', async t => {
        const { page, network, posts, errors } = await setup(t);
        let release;
        if (inFlight) network.hold = new Promise(r => { release = r; });
        else network.save = false;
        const arrived = inFlight && page.waitForRequest(r => r.url().endsWith('/saveAnalytics') && !!r.postDataJSON().srSeq);
        const sent = firstStudy(page);
        if (inFlight) await arrived;
        else await sent;
        await page.evaluate(() => {
            finalizeSession([{type:'sentences', key:'we crossed the bridge.', firstAttempt:true}], true, 'study-two');
            queueSessionEvent('study', {durationMs:210000});
        });
        network.save = true;
        release?.();
        await sent;
        await page.evaluate(() => flushAnalytics({foreground:true}));
        const first = posts.find(b => b.srState), retry = posts.filter(b => b.srState).at(-1);
        assert.ok(retry.srSeq > first.srSeq);
        assert.equal(retry.srDelta, true);
        assert.equal(retry.srIncrementSeq, first.srSeq);
        assert.equal(retry.srState.vocab.bridge.lastResult, 'failure');
        assert.equal(retry.srState.sentences['we crossed the bridge.'].lastResult, 'success');
        assert.deepEqual(errors, []);
    });
}

for (const fault of ['wrong', 'missing']) {
    test('a ' + fault + ' sequence on a modern receipt cannot confirm an update', async t => {
        const { page, network, posts, errors } = await setup(t);
        network.fault = fault;
        await firstStudy(page);
        const sent = posts.find(b => b.srState);
        assert.deepEqual(await page.evaluate(() => [confirmedSrSeq, srPendingSeq,
            analyticsQueue.filter(e => e.type === 'session').length]), [0, sent.srSeq, 1]);
        network.fault = '';
        network.alreadyApplied = true;
        await page.evaluate(() => flushAnalytics({foreground:true}));
        const retry = posts.filter(b => b.srState).at(-1);
        assert.equal(retry.srSeq, sent.srSeq);
        assert.equal(retry.events[0].eventId, sent.events[0].eventId);
        assert.deepEqual(await page.evaluate(() => [confirmedSrSeq, srPendingSeq]), [sent.srSeq, 0]);
        assert.deepEqual(errors, []);
    });
}

test('the update still replays if storage stops accepting writes between the state and its mirrors', async t => {
    const { page, network, posts, errors, login } = await setup(t);
    await page.evaluate(() => {
        const set = Storage.prototype.setItem;
        Storage.prototype.setItem = function (key, value) {
            if (/^csPendingSR(Seq|Increment)_pear$/.test(key)) throw new DOMException('full', 'QuotaExceededError');
            return set.call(this, key, value);
        };
    });
    network.save = false;
    await firstStudy(page);
    const sent = posts.find(b => b.srState);
    assert.equal(await page.evaluate(() => localStorage.getItem('csPendingSRSeq_pear')), null);
    await login('pear', () => { network.save = true; posts.length = 0; });
    const retry = posts.find(b => b.srState);
    assert.ok(retry, 'a missing mirror must not drop the only recoverable update');
    assert.equal(retry.srSeq, sent.srSeq);
    assert.equal(retry.srIncrementSeq, sent.srSeq);
    assert.deepEqual(retry.srState, sent.srState);
    assert.deepEqual(errors, []);
});

test('an earlier tab cannot erase a newer update when its sequence mirror is stale', async t => {
    const { page, network, errors } = await setup(t);
    let release;
    network.hold = new Promise(r => { release = r; });
    const arrived = page.waitForRequest(r => r.url().endsWith('/saveAnalytics') && !!r.postDataJSON().srSeq);
    const saving = firstStudy(page);
    const sent = (await arrived).postDataJSON();
    try {
        await page.evaluate(seq => {
            const key = 'csPendingSRState_pear';
            const saved = JSON.parse(localStorage.getItem(key));
            saved.seq = seq + 1;
            saved.delta.vocab.newer = {lastResult:'failure'};
            localStorage.setItem(key, JSON.stringify(saved));
        }, sent.srSeq);
    } finally { release(); }
    await saving;
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('csPendingSRState_pear'))?.seq), sent.srSeq + 1);
    assert.deepEqual(errors, []);
});

test('an offline upgrade can study again and restart before the first verified profile', async t => {
    const { page, network, posts, login, errors } = await setup(t);
    const unchanged = {lastSession:1, interval:3, lastResult:'success'};
    const vocab = Object.fromEntries(Array.from({length:900}, (_, i) => ['known-' + i, unchanged]));
    const failed = {lastSession:10, interval:1, lastResult:'failure'};
    await page.evaluate(({vocab, failed}) => {
        localStorage.setItem('csPendingSRState_pear', JSON.stringify({
            vocab:{...vocab, bridge:failed}, sentences:{}, sentencePairs:{}
        }));
        localStorage.setItem('csPendingSRIncrement_pear', '1');
        localStorage.setItem('csPendingSRSeq_pear', '202');
        markSRSessionAdvancedToday();
    }, {vocab, failed});
    network.profile = {srSeq:201, sessionCount:10, srState:{
        vocab:{...vocab, serverOnly:unchanged}, sentences:{}, sentencePairs:{}
    }};
    network.offline = true;
    await login('pear', () => { posts.length = 0; });
    await page.evaluate(() => {
        finalizeSession([{type:'sentences', key:'new line', firstAttempt:true}], true, 'next');
        queueSessionEvent('study', {durationMs:180000});
    });
    await login();
    assert.ok(posts.every(b => !b.srState));
    network.offline = false;
    await page.evaluate(() => retryOfflineLogin());
    await page.evaluate(() => flushAnalytics({foreground:true}));
    const sent = posts.find(b => b.srState);
    assert.equal(sent?.srDelta, true);
    assert.ok(sent.srSeq > 202);
    assert.equal(sent.srIncrementSeq, 202);
    assert.equal(Object.keys(sent.srState.vocab).length, 1);
    assert.deepEqual(sent.srState.vocab.bridge, failed);
    assert.equal(sent.srState.sentences['new line'].lastResult, 'success');
    assert.equal(await page.evaluate(() => authActiveUser.srState.vocab.serverOnly.interval), 3);
    assert.deepEqual(errors, []);
});

test('another session on the same counter does not resend an untouched result', async t => {
    const { page, posts, errors } = await setup(t);
    await page.evaluate(async () => {
        authActiveUser.sessionCount = 20;
        markSRSessionAdvancedToday();
        for (const key of ['previous-result', 'new-result']) {
            finalizeSession([{type:'vocab', key, firstAttempt:true}], true, key);
            queueSessionEvent('study', {durationMs:180000});
            await flushAnalytics({foreground:true});
        }
    });
    assert.deepEqual(posts.filter(b => b.srState).map(b => Object.keys(b.srState.vocab)),
        [['previous-result'], ['new-result']]);
    assert.deepEqual(errors, []);
});

test('a required password change retains the verified profile for pending updates', async t => {
    const { page, network, errors } = await setup(t);
    network.profile = {needsPasswordChange:true, sessionCount:37, srSeq:222,
        srState:{vocab:{current:{lastResult:'success'}}}, targets:[{target:4}]};
    await page.reload();
    await page.waitForFunction(() => window.studentBoot.ready);
    await page.locator('#profile-list').getByText('pear', {exact:true}).click();
    await page.locator('#new-password').waitFor();
    assert.deepEqual(await page.evaluate(() => [authActiveUser.sessionCount, authActiveUser.srSeq,
        authActiveUser.srState?.vocab?.current?.lastResult, authActiveUser.targets?.[0]?.target]),
        [37, 222, 'success', 4]);
    assert.deepEqual(errors, []);
});
