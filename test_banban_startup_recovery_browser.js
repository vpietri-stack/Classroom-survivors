'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { fixture } = require('./scripts/banban-browser-fixture.cjs');

async function signIn(page) {
    await page.locator('#login-username').fill('pear');
    await page.locator('#login-password').fill('fixture');
    await page.locator('#loginOverlay').getByRole('button',{name:'登录',exact:true}).click();
}

test('failed prerequisites get one clean startup after sign-in and recover the actual lesson', async t => {
    let documents = 0, probes = 0, logins = 0;
    const failed = new Set(['translations.js','phonics_content.js','content_pu1.js','non_spelling_content.js',
        'preview_notes.js','boot.js','speech_ui.js','game.js','handwriting.js','study_mode.js']);
    const { page, url } = await fixture(t, async (route, u) => {
        if (u.pathname === '/index.html') documents++;
        if (u.pathname === '/__banban_local/api/login') logins++;
        if (u.searchParams.has('bb_asset_probe')) { probes++; return false; }
        if (documents === 1 && failed.has(u.pathname.slice(1))) {
            await route.abort(); return true;
        }
        return false;
    });
    await page.goto(url + '&td=0#home');
    await page.waitForFunction(() => window.studentBoot?.probeOk);
    assert.equal(documents,1,'the form is left alone');
    await page.evaluate(() => localStorage.setItem('csAnalyticsQueue_sibling','[{"type":"session","eventId":"keep"}]'));
    await signIn(page);
    await page.getByText('Hello, pear!').waitFor();
    assert.equal(documents,2);
    assert.equal(logins,2,'the previously selected profile reauthenticates once');
    assert.equal(probes,1);
    assert.equal(page.url(),url + '&td=0#home');
    assert.equal(await page.evaluate(() => BanBanFeedback.snapshot().startupRetried),true);
    assert.deepEqual(await page.evaluate(() => [
        studentBoot.ready, selectedClassContent.book, selectedClassContent.page,
        sessionStorage.getItem('bbBootProfile'), JSON.parse(localStorage.csAnalyticsQueue_sibling)[0].eventId,
        typeof window.initStudyMode, typeof window.SpeechUI
    ]), [true,'PU1','97',null,'keep','function','object']);
    await page.evaluate(() => initStudyMode());
    await page.waitForFunction(() => STUDY_STATE.active && !!STUDY_STATE.round);
    await page.reload();
    await page.locator('#profile-list').getByText('pear',{exact:true}).waitFor();
    assert.equal(logins,2,'a later normal reload never replays sign-in');
});

test('persistent asset failure stops at visible manual reload and working feedback', async t => {
    let documents = 0, probes = 0;
    const {page,url} = await fixture(t, async (route, u) => {
        if (u.pathname === '/index.html') documents++;
        if (u.searchParams.has('bb_asset_probe')) { probes++; return false; }
        if (u.pathname === '/study_mode.js') { await route.abort(); return true; }
        return false;
    });
    await page.goto(url);
    await signIn(page);
    await page.waitForURL(/bb_boot_retry=1/);
    await page.locator('#studentBootRetry').waitFor();
    await page.waitForFunction(() => studentBoot.probeOk && studentBoot.parsed);
    await page.evaluate(() => { studentBoot.tryRecovery(); studentBoot.tryRecovery(); });
    await page.locator('#studentBootStatus [data-bb-report]').click();
    await page.locator('#bb-report textarea').fill('打不开');
    assert.equal(await page.locator('#bb-report textarea').inputValue(),'打不开');
    assert.equal(documents,2);
    assert.equal(probes,2);
    assert.equal(await page.evaluate(() => studentBoot.ready),false);
    assert.ok(await page.evaluate(() => BanBanFeedback.snapshot().events.some(e => e.step==='asset-load-failed' && e.asset==='study_mode.js')));
});

test('a missing auth script can recover before login, without a saved password', async t => {
    let documents = 0, attempts = 0;
    const { page, url } = await fixture(t, async (route, u) => {
        if (u.pathname === '/index.html') documents++;
        if (u.pathname === '/frontend_auth.js' && !u.searchParams.has('bb_asset_probe')) {
            if (++attempts === 1) { await route.abort(); return true; }
        }
        return false;
    });
    await page.goto(url, {waitUntil:'commit'});
    await page.locator('#loginOverlay').waitFor();
    await page.waitForFunction(() => window.studentBoot?.ready);
    assert.equal(attempts,2);
    assert.equal(documents,2);
    assert.equal(page.url(),url);
});

test('a wrong-type probe does not discard the current document or prevent reporting', async t => {
    let documents = 0;
    const {page,url} = await fixture(t, async (route, u) => {
        if (u.pathname === '/index.html') documents++;
        if (u.pathname !== '/study_mode.js') return false;
        if (u.searchParams.has('bb_asset_probe')) await route.fulfill({contentType:'text/html',body:'unavailable'});
        else await route.abort();
        return true;
    });
    await page.goto(url);
    await signIn(page);
    await page.locator('#studentBootRetry').waitFor();
    await page.waitForFunction(() => BanBanFeedback.snapshot().events.some(e => e.step === 'asset-probe' && e.result === 'wrong-type'));
    await page.locator('#studentBootStatus [data-bb-report]').click();
    await page.locator('#bb-report textarea').waitFor();
    assert.equal(documents,1);
});
