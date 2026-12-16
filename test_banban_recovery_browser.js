'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { fixture, profile } = require('./scripts/banban-browser-fixture.cjs');

test('late profile selection recovers only that account, even after a lost acknowledgment', async t => {
    const received = new Map(), writes = [];
    let available = false;
    const { page, errors, url } = await fixture(t, async (route, u, request) => {
        if (u.pathname !== '/__banban_local/api/saveAnalytics') return false;
        const body = request.postDataJSON();
        writes.push({body, token:request.headers()['x-auth-token'] || body.authToken});
        if (!available) {
            await route.abort();
            return true;
        }
        const addedEventIds = [], duplicateEventIds = [];
        for (const row of body.events) {
            (received.has(row.eventId) ? duplicateEventIds : addedEventIds).push(row.eventId);
            received.set(row.eventId, row);
        }
        await route.fulfill({json:{addedEventIds, duplicateEventIds, srSeq:body.srSeq}});
        return true;
    });
    // WebKit's route interception omits Blob bodies. Exercise its browser
    // fallback to keepalive fetch, and the native beacon on Chromium.
    if (process.env.BANBAN_WEBKIT === '1') await page.addInitScript(() => {
        Object.defineProperty(navigator, 'sendBeacon', {value:() => false});
    });
    await page.goto(url);
    await page.evaluate(users => {
        localStorage.setItem('savedUsers', JSON.stringify(users));
        for (const user of users) {
            const { id } = user;
            localStorage.setItem('csAnalyticsQueue_' + id, JSON.stringify([
                {type:'session', sessionType:'study', ownerId:id, eventId:'se_' + id, data:{}},
                {type:'exercise', ownerId:id, eventId:'ex_' + id}
            ]));
            localStorage.setItem('csPendingSRState_' + id, JSON.stringify({vocab:{[id]:{interval:2}}}));
            localStorage.setItem('csPendingSRSeq_' + id, id === 'pear' ? '101' : '201');
            localStorage.setItem('csPendingSRIncrement_' + id, '1');
        }
    }, [profile('pear'),profile('plum')]);
    const signIn = async id => {
        // In this ordering the deferred curriculum already ran without a user.
        await page.waitForFunction(() => window.studentBoot.ready === true);
        await page.locator('#profile-list').getByText(id, {exact:true}).click();
        await page.getByText('Hello, ' + id + '!').waitFor();
    };
    await page.reload();
    await signIn('pear');
    await page.evaluate(() => flushAnalytics());
    const pending = () => page.evaluate(() => JSON.parse(localStorage.getItem('csAnalyticsQueue_pear') || '[]').map(e => e.eventId));
    assert.ok((await pending()).includes('se_pear'), 'failed saves and login diagnostics must preserve the completion');
    assert.equal(await page.evaluate(() => BanBanFeedback.snapshot().practice.completion),'queued');
    assert.ok(writes.some(w => w.body.events.some(e => e.eventId === 'se_pear')));
    await page.evaluate(() => goBackToProfiles());
    assert.equal(await page.evaluate(() => BanBanFeedback.snapshot().practice.completion),undefined);
    available = true;
    await signIn('plum');
    await page.evaluate(() => flushAnalytics());
    assert.ok(received.has('se_plum'));
    assert.ok(!received.has('se_pear'));
    assert.ok((await pending()).includes('se_pear'));
    // An earlier request may have been written despite a missing response.
    received.set('se_pear', {type:'session'});
    await page.reload();
    await signIn('pear');
    await page.waitForFunction(() => sessionSaveConfirmed('se_pear'));
    assert.equal(await page.evaluate(() => BanBanFeedback.snapshot().practice.completion),'confirmed');
    assert.deepEqual(await pending(), []);
    assert.equal(await page.evaluate(() => localStorage.getItem('csPendingSRState_pear')), null);
    assert.equal([...received.values()].filter(e => e.type === 'session').length, 2);
    for (const {body,token} of writes) {
        if (body.events[0]?.diagnostic === 'lastBreath') continue;
        assert.equal(token, 'fixture-' + body.studentId);
        for (const e of body.events) if (e.ownerId) assert.equal(e.ownerId, body.studentId);
        if (body.srState) assert.deepEqual(Object.keys(body.srState.vocab),[body.studentId]);
    }
    assert.deepEqual(errors, []);
});

test('offline profile waits for matching credentials and reconnects without sending a sibling’s work', async t => {
    let offline = true;
    const tokens = [];
    const { page, url, errors } = await fixture(t, async (route, u, request) => {
        if (u.pathname === '/__banban_local/api/login' && offline) {
            await route.abort(); return true;
        }
        if (u.pathname !== '/__banban_local/api/saveAnalytics') return false;
        tokens.push(request.headers()['x-auth-token']);
        await route.fulfill({json:{addedEventIds:request.postDataJSON().events.map(e => e.eventId)}});
        return true;
    });
    await page.goto(url);
    await page.evaluate(user => {
        localStorage.setItem('savedUsers',JSON.stringify([user]));
        localStorage.setItem('csSessionToken','fixture-pear');
        localStorage.setItem('csAnalyticsQueue_plum', JSON.stringify([
            {type:'session', sessionType:'study', ownerId:'plum', eventId:'se_plum',data:{}}
        ]));
    }, profile('plum'));
    await page.reload();
    await page.locator('#profile-list').getByText('plum', {exact:true}).click();
    await page.getByText('Hello, plum!').waitFor();
    await page.evaluate(async () => { await flushAnalyticsViaBeacon(); await flushAnalytics(); });
    assert.deepEqual(tokens, []);
    offline = false;
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await page.waitForFunction(() => sessionSaveConfirmed('se_plum'));
    assert.deepEqual(tokens,['fixture-plum']);
    // Switching the active profile in a different tab must not change this
    // tab's authenticated save owner.
    await page.evaluate(async () => {
        localStorage.setItem('csSessionToken','fixture-pear');
        queueExerciseEvent('match','study');
        await flushAnalytics();
    });
    assert.deepEqual(tokens,['fixture-plum','fixture-plum']);
    assert.deepEqual(errors,[]);
});
