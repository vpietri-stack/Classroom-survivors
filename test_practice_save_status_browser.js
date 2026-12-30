'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { fixture, profile } = require('./scripts/banban-browser-fixture.cjs');

async function setup(t) {
    const net = { backup:false, save:true }, sessions = [], snapshots = [];
    const { page, url, errors } = await fixture(t, async (route,u,req) => {
        // Diagnostics off normally selects a different localhost port.
        // Keep all calls on this fixture's private intercepted origin.
        if (u.pathname === '/config.js') {
            const config = require('node:fs').readFileSync(require.resolve('./config.js'),'utf8');
            await route.fulfill({contentType:'text/javascript',body:config.replace('http://localhost:7074/api','/__banban_local/api')});
        } else if (u.pathname.endsWith('/studyResume') || u.pathname.endsWith('/gameResume')) {
            if (req.method() === 'GET') await route.fulfill({json:{enabled:true, version:0}});
            else {
                const body = req.postDataJSON();
                if (body.snapshot) snapshots.push(body.snapshot);
                if (net.backup) await route.fulfill({json:{enabled:true, version:1,runId:body.runId}});
                else await route.abort();
            }
        } else if (u.pathname.endsWith('/saveAnalytics')) {
            const b = req.postDataJSON();
            sessions.push(...b.events.filter(e => e.type === 'session').map(e => [b.studentId,e.eventId]));
            if (!net.save) await route.abort();
            else await route.fulfill({json:{addedEventIds:b.events.map(e => e.eventId),srSeq:b.srSeq}});
        } else return false;
        return true;
    });
    await page.addInitScript(() => {
        Object.defineProperty(navigator, 'sendBeacon', {value:() => false});
        const local = localStorage, set = Storage.prototype.setItem;
        Object.defineProperty(window, 'localStorage', {get(){
            if (window.failure === 'denied') throw new DOMException('test', 'SecurityError');
            return local;
        }});
        Storage.prototype.setItem = function (k,v) {
            if (window.failure === 'full' || window.failure === 'delta' && k.startsWith('csPendingSRState_'))
                throw new DOMException('test', 'QuotaExceededError');
            return set.call(this,k,v);
        };
    });
    await page.goto(url.replace('feedback=1','feedback=0'));
    await page.evaluate(users => localStorage.setItem('savedUsers',JSON.stringify(users)),[profile('pear'),profile('plum')]);
    await page.reload();
    await page.waitForFunction(() => window.studentBoot.ready);
    await page.locator('#profile-list').getByText('pear',{exact:true}).click();
    await page.locator('#home-study-start').waitFor();
    assert.deepEqual(await page.evaluate(()=>[!!window.BanBanFeedback,_offlineFallback,API_BASE_URL]),
        [false,false,'/__banban_local/api']);
    await page.evaluate(() => flushAnalytics({foreground:true}));
    return {page,errors,net,sessions,snapshots};
}

// Keep storage unavailable until the real activation. An automatic checkpoint
// between the test's focus and click would otherwise hide the button first.
async function recoverOnRetry(button) {
    await button.evaluate(el=>el.addEventListener('click',()=>{window.failure='';},{capture:true,once:true}));
}

for (const mode of ['denied','full']) {
    test('Study warns during the lesson with ' + mode + ' storage and retries the current answer', async t => {
        const {page,net,errors,snapshots} = await setup(t);
        await page.setViewportSize({width:320,height:568});
        await page.evaluate(mode => {window.failure=mode;},mode);
        await page.locator('#home-study-start').tap();
        await page.locator('#roundA-container button').first().waitFor();
        const panel=page.locator('[data-practice-save="study"]');
        assert.equal(await panel.isVisible(),true,'a missing local checkpoint needs a visible warning');
        assert.match(await panel.innerText(),/不要关闭/);
        assert.ok(await panel.getByRole('status').isVisible());
        const button=panel.getByRole('button',{name:'重试保存'});
        const box=await button.boundingBox();
        assert.ok(box && box.height>=44 && box.y>=0 && box.y+box.height<=568 && box.x>=0 && box.x+box.width<=320);
        const run=await page.evaluate(()=>StudyRecovery.runId());
        const word=await page.evaluate(()=>currentTTSWord);
        const buttons=page.locator('#roundA-container button');
        const n=await buttons.count();
        const choice=(await buttons.allTextContents()).findIndex(t=>t.trim()===word);
        assert.notEqual(choice,-1);
        await buttons.nth(choice).tap();
        await page.waitForFunction(n=>document.querySelectorAll('#roundA-container button').length<n,n);
        assert.equal(await button.isVisible(),true);
        net.backup=true;
        await recoverOnRetry(button);
        await button.focus();
        await page.keyboard.press('Enter');
        await page.waitForFunction(()=>Object.keys(localStorage).some(k=>k.startsWith('csStudyResume_v1_') &&
            JSON.parse(localStorage.getItem(k)).snapshot.state.remainingWordsRoundA.length===4),null,{timeout:1800});
        await page.waitForFunction(()=>document.querySelector('[data-practice-save="study"]')?.dataset.state==='local');
        assert.match(await panel.innerText(),/这台设备/);
        assert.equal(await page.evaluate(()=>StudyRecovery.runId()),run);
        assert.equal(await page.evaluate(()=>STUDY_STATE.remainingWordsRoundA.length),n-1);
        assert.ok(snapshots.every(s=>s.runId===run));
        assert.deepEqual(errors,[]);
    });
}

test('Study completion checks both the session copy and the review answers before claiming local safety', async t => {
    const {page,net,errors,sessions} = await setup(t);
    net.save=false;
    await page.evaluate(async()=>{
        window.failure='delta';
        studyCancelPending();
        document.getElementById('startScreen').classList.add('hidden');
        document.getElementById('studyModeOverlay').classList.remove('hidden');
        STUDY_STATE.active=true;
        STUDY_STATE.startTime=Date.now()-300000;
        srStudyResults.push({type:'vocab',key:'item',firstAttempt:true});
        await finishStudySession();
    });
    const state=page.locator('#study-save-state');
    assert.match(await state.innerText(),/不要关闭/);
    assert.equal(await page.locator('#study-credit').isVisible(),false);
    const button=page.locator('[data-retry-save]');
    await page.evaluate(()=>{window.failure='';});
    await button.tap();
    await page.waitForFunction(()=>document.getElementById('study-save-state').textContent.includes('这台设备'));
    assert.ok(await page.evaluate(()=>localStorage.getItem('csPendingSRState_pear')));
    net.save=true;
    await button.tap();
    await page.getByText('本次学习记录已保存',{exact:true}).waitFor();
    assert.equal(new Set(sessions.map(s=>s[1])).size,1);
    assert.deepEqual(errors,[]);
});

test('a Gomoku checkpoint can recover in place and completion retries are scoped to the visible player',async t=>{
    const {page,net,errors,sessions}=await setup(t);
    await page.evaluate(async()=>{
        await GameRuntime.ensureScene('gomoku');
        window.failure='full';
        loadContent(); gomokuDifficulty='hardest'; triggerGomoku('regular');
        GameRecovery.capture();
    });
    const active=page.locator('[data-practice-save="game"]');
    assert.equal(await active.isVisible(),true);
    assert.match(await active.innerText(),/不要关闭/);
    const run=await page.evaluate(()=>GameRecovery.runId());
    await recoverOnRetry(active.getByRole('button'));
    net.backup=true;
    await active.getByRole('button').tap();
    await page.waitForFunction(()=>Object.keys(localStorage).some(k=>k.startsWith('csGameResume_v1_')));
    assert.equal(await page.evaluate(()=>GameRecovery.runId()),run);
    net.save=false;
    const id=await page.evaluate(async()=>{
        window.failure='full';
        const id=queueSessionEvent('gomoku',{totalTimeSec:180});
        await flushAnalytics({foreground:true});
        document.getElementById('gomokuScreen').classList.add('hidden');
        document.getElementById('gomokuGameOverScreen').classList.remove('hidden');
        return id;
    });
    const card=page.locator('[data-practice-save="gomoku"]');
    assert.match(await card.innerText(),/不要关闭/);
    assert.equal(await active.isVisible(),false);
    net.save=true;
    await card.getByRole('button').tap();
    await page.waitForFunction(id=>sessionSaveConfirmed(id),id);
    assert.match(await card.innerText(),/已保存/);
    assert.equal(await card.getByRole('button').isVisible(),false);
    assert.ok(sessions.length&&sessions.every(([owner,saved])=>owner==='pear'&&saved===id));
    assert.deepEqual(errors,[]);
});

test('completion status appears on Home without diagnostics and cannot leak to a sibling',async t=>{
    const {page,net,errors,sessions}=await setup(t);
    net.save=false;
    const id=await page.evaluate(async()=>{
        const id=queueSessionEvent('uno',{totalTimeSec:199});
        await flushAnalytics({foreground:true});
        return id;
    });
    const home=page.locator('[data-practice-save="home"]');
    assert.ok(await home.isVisible());
    assert.match(await home.innerText(),/这台设备/);
    assert.ok(await home.getByRole('button').isVisible());
    assert.equal(await page.locator('[data-practice-save="uno"]').getAttribute('data-state'),'local');
    await page.evaluate(()=>window.heldRetry=document.querySelector('[data-practice-save="home"] button').onclick);
    await page.evaluate(()=>goBackToProfiles());
    await page.locator('#profile-list').getByText('plum',{exact:true}).click();
    await page.getByText('Hello, plum!').waitFor();
    net.save=true;
    await page.evaluate(()=>window.heldRetry());
    assert.equal(await home.isVisible(),false);
    assert.ok(sessions.every(([owner,saved])=>owner==='pear'&&saved===id));
    assert.deepEqual(errors,[]);
});

test('a missing or refused Web Audio context cannot block a checkpoint', async t => {
    const {page,errors}=await setup(t);
    await page.evaluate(()=>{
        window.failure='full';
        Object.defineProperty(window,'AudioContext',{configurable:true,value:undefined});
        Object.defineProperty(window,'webkitAudioContext',{configurable:true,value:undefined});
        initAudio();
        Object.defineProperty(window,'AudioContext',{value:class {
            constructor(){throw new DOMException('effects unavailable','NotAllowedError');}
        }});
        initAudio();
    });
    await page.locator('#home-study-start').tap();
    await page.locator('#roundA-container button').first().waitFor();
    assert.ok(await page.locator('[data-practice-save="study"]').isVisible());
    assert.deepEqual(errors,[]);
});

test('Retry from Home cannot replace a newer checkpoint from another tab', async t => {
    const {page,errors}=await setup(t);
    await page.evaluate(()=>{window.failure='full';});
    await page.locator('#home-study-start').tap();
    await page.locator('#roundA-container button').first().waitFor();
    const key=await page.evaluate(()=>{
        exitStudyMode();
        document.getElementById('startScreen').classList.remove('hidden');
        window.failure='';
        const scope=location.pathname.replace(/index\.html$/i, '').replace(/\/+$/, '').replace(/[^a-z0-9]/gi, '_');
        const key='csStudyResume_v1_'+scope+'_pear';
        localStorage.setItem(key,JSON.stringify({status:'active',runId:'later_tab',snapshot:{
            owner:'pear',runId:'later_tab',createdAt:Date.now()+5000,seq:30
        }}));
        return key;
    });
    const home=page.locator('[data-practice-save="study-home"]');
    await home.getByRole('button').tap();
    assert.equal(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).runId,key),'later_tab');
    assert.equal(await home.getAttribute('data-state'),'volatile');
    assert.deepEqual(errors,[]);
});

test('Retry on short screens stays reachable when effects cannot start', async t => {
    const {page,errors}=await setup(t);
    await page.setViewportSize({width:568,height:320});
    await page.evaluate(async()=>{
        await GameRuntime.ensureScene('gomoku');
        Object.defineProperty(window,'AudioContext',{configurable:true,value:undefined});
        Object.defineProperty(window,'webkitAudioContext',{configurable:true,value:undefined});
        window.failure='full';
        loadContent(); gomokuDifficulty='hardest'; triggerGomoku('regular'); GameRecovery.capture();
    });
    const card=page.locator('[data-practice-save="game"]');
    const retry=card.getByRole('button');
    const box=await retry.boundingBox();
    assert.ok(box&&box.y>=0&&box.height>=44&&box.y+box.height<=320);
    await recoverOnRetry(retry);
    await retry.tap({timeout:2500});
    await page.waitForFunction(()=>document.querySelector('[data-practice-save="game"]')?.dataset.state==='local');
    assert.deepEqual(errors,[]);
});

test('A matching counter alone does not prove this device stored the answers', async t => {
    const {page,net,errors}=await setup(t);
    net.save=false;
    const id=await page.evaluate(()=>{
        srPendingSeq=Date.now();
        srPendingIsDelta=true;
        srPendingDelta=srPendingState={vocab:{circle:{interval:1}}};
        localStorage.setItem('csPendingSRState_pear', JSON.stringify({__srDelta:true,seq:srPendingSeq,delta:{vocab:{star:{interval:2}}}}));
        return queueSessionEvent('uno',{totalTimeSec:177});
    });
    assert.equal(await page.evaluate(id=>PracticeSaveStatus.localCopy(id),id),false);
    assert.match(await page.locator('[data-practice-save="home"]').innerText(),/不要关闭/);
    assert.deepEqual(errors,[]);
});
