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

test('a full local profile cache cannot turn a successful login into an offline session', async t => {
    const {page,url,errors} = await fixture(t, async (route,u,request) => {
        if (u.pathname !== '/__banban_local/api/saveAnalytics') return false;
        await route.fulfill({json:{addedEventIds:request.postDataJSON().events.map(e=>e.eventId)}});
        return true;
    });
    await page.addInitScript(() => {
        Object.defineProperty(navigator,'sendBeacon',{value:()=>false});
        const put = Storage.prototype.setItem;
        Storage.prototype.setItem = function(k,v) {
            if (window.noProfileSpace && ['activeUserId','savedUsers'].includes(k))
                throw new DOMException('test quota','QuotaExceededError');
            return put.call(this,k,v);
        };
    });
    await page.goto(url);
    await page.evaluate(people=>localStorage.setItem('savedUsers',JSON.stringify(people)),[profile('pear'),profile('plum')]);
    await page.reload();
    await page.evaluate(() => { window.noProfileSpace = true; });
    await page.locator('#profile-list').getByText('pear',{exact:true}).click();
    await page.getByText('Hello, pear!').waitFor();
    assert.equal(await page.evaluate(()=>_offlineFallback),false);
    assert.equal(await page.evaluate(async()=>{
        const row = queueSessionEvent('study',{});
        await flushAnalytics();
        return sessionSaveConfirmed(row);
    }),true);
    await page.evaluate(()=>{goBackToProfiles(); showLoginScreen(false);});
    await page.locator('#login-username').fill('testnew');
    await page.locator('#login-password').fill('fixture');
    await page.locator('#loginOverlay').getByRole('button',{name:'登录',exact:true}).click();
    await page.getByText('Hello, testnew!').waitFor();
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.savedUsers).map(u=>u.id)),['pear','plum']);
    assert.deepEqual(errors,[]);
});

test('a stalled silent login releases the save, preserves the completion and allows manual recovery', async t => {
    let reject = true, refresh = 0;
    const {page,url,errors} = await fixture(t, async(route,u,request) => {
        if (u.pathname === '/__banban_local/api/login') {
            refresh++;
            await new Promise(resolve=>setTimeout(resolve,600));
            await route.fulfill({json:{id:'pear',token:'fixture-pear'}}).catch(()=>{});
            return true;
        }
        if (u.pathname !== '/__banban_local/api/saveAnalytics') return false;
        await route.fulfill(reject ? {status:401,json:{}} : {json:{addedEventIds:request.postDataJSON().events.map(e=>e.eventId)}});
        return true;
    });
    await page.goto(url);
    const result = await page.evaluate(async user=>{
        authActiveUser = user;
        localStorage.setItem('savedUsers',JSON.stringify([user]));
        setSessionToken('fixture-old');
        const native = window.setTimeout;
        // Accelerate the save watchdog. The server outlives the timeout.
        window.setTimeout = (fn,ms,...args)=>native(fn,ms===12000 ? 150 : ms,...args);
        const id = queueSessionEvent('study',{});
        await flushAnalytics();
        window.setTimeout=native;
        return {id,auth:getSessionToken(),pending:JSON.parse(localStorage.csAnalyticsQueue_pear).map(e=>e.eventId)};
    }, profile('pear'));
    assert.equal(refresh,1);
    assert.equal(result.auth,'fixture-old','a late sign-in response is ignored');
    assert.deepEqual(result.pending,[result.id]);
    reject=false;
    await page.evaluate(()=>flushAnalytics({foreground:true}));
    assert.equal(await page.evaluate(id=>sessionSaveConfirmed(id),result.id),true);
    assert.deepEqual(errors,[]);
});

test('Study warns when neither a receipt nor a persistent copy exists, then recovers in place', async t => {
    let online = false;
    const ids = new Set();
    const {page,url,errors} = await fixture(t, async (route,u,request)=>{
        if (u.pathname !== '/__banban_local/api/saveAnalytics') return false;
        const events=request.postDataJSON().events;
        for (const row of events) if (row.type==='session') ids.add(row.eventId);
        if (online) await route.fulfill({json:{addedEventIds:events.map(e=>e.eventId)}});
        else await route.abort();
        return true;
    });
    await page.goto(url);
    await page.evaluate(async user=>{
        authActiveUser = user;
        setSessionToken('fixture-pear');
        const put=Storage.prototype.setItem;
        Storage.prototype.setItem=function(k,v) {
            if (/^cs(AnalyticsQueue|RecoverySessions)_/.test(k)) throw new DOMException('quota','QuotaExceededError');
            return put.call(this,k,v);
        };
        studyCancelPending();
        document.getElementById('studyModeOverlay').classList.remove('hidden');
        STUDY_STATE.active=true;
        STUDY_STATE.startTime=Date.now()-300000;
        await finishStudySession();
    },profile('pear'));
    await page.getByText(/请先不要关闭/).waitFor();
    assert.equal(await page.locator('#bb-study-report').isVisible(),false);
    assert.equal(await page.evaluate(()=>BanBanFeedback.snapshot().practice.completion),'queued');
    online=true;
    await page.getByRole('button',{name:'重试保存'}).click();
    await page.getByText('本次学习记录已保存').waitFor();
    assert.equal(ids.size,1);
    assert.deepEqual(errors,[]);
});
