'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const fs = require('node:fs');
const {chromium} = require('playwright-core');
const {makeServer} = require('./scripts/banban_report_followup_local.cjs');

test('mobile form reaches real report intake and private inbox with all three consent routes', async () => {
    const demo = makeServer(), host = await demo.start();
    let browser;
    try {
        browser = await chromium.launch({
            executablePath: process.env.BANBAN_CHROMIUM || (fs.existsSync('C:/Program Files/Google/Chrome/Application/chrome.exe')
                ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : undefined), headless: true });
        const page = await browser.newPage({ viewport:{ width:390,height:720 }, isMobile:true, hasTouch:true });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route('**/*', route => route.request().url().startsWith(host + '/') ? route.continue() : route.abort());
        const open = async (mode = '/') => {
            await page.goto(host + mode);
            await page.locator('#start').click();
            assert.equal(await page.locator('[name=followUp]').isChecked(), true);
            assert.equal(await page.locator('[name=studentName]').isVisible(), mode.includes('guest'));
        };
        const send = async (description = '\u6253\u4e0d\u5f00') => {
            if (description !== null) await page.locator('[name=description]').fill(description);
            await page.locator('button[type=submit]').click();
            await page.waitForFunction(() => /BB-[A-F0-9]{20}/.test(document.querySelector('[role=status]').textContent));
            return /BB-[A-F0-9]{20}/.exec(await page.locator('[role=status]').innerText())[0];
        };
        await open();
        await page.locator('[name=followUp]').uncheck();
        const field = page.locator('[name=description]');
        assert.equal(await field.getAttribute('required'), '');
        await page.locator('[name=category]').selectOption('other');
        for (const blank of ['', '  \u3000  ']) {
            await field.fill(blank);
            await page.locator('button[type=submit]').click();
            assert.match(await page.locator('[role=status]').innerText(), /\u8bf7\u5199\u4e00\u53e5\u8bdd/);
            assert.equal(await field.evaluate(el => document.activeElement === el), true);
            assert.equal(demo.requests.length, 0);
        }
        const anonymous = await send('  CAFE-42BA-DACE-BABE-9ACE-FACE \u5361\u4f4f  ');
        assert.equal(demo.requests[0].payload.description, '[reset code removed] \u5361\u4f4f');
        assert.equal(demo.requests[0].sentAuth, false);
        assert.equal(demo.requests[0].payload.followUp, undefined);

        await open();
        await page.locator('[name=attach]').uncheck();
        assert.match(await page.locator('#bb-report-followup-info').innerText(), /Demo Student/);
        const signedIn = await send();
        assert.equal(demo.requests[1].sentAuth, true);
        assert.deepEqual(demo.requests[1].payload.followUp, { mode: 'account' });
        assert.equal(demo.requests[1].payload.diagnostics, null);

        await open('/?mode=guest');
        assert.equal(await page.locator('[name=studentName]').isVisible(), true);
        assert.equal(await page.locator('[name=studentName]').getAttribute('required'), '');
        await page.locator('[name=studentName]').fill('Sample Learner');
        await page.locator('[name=studentClass]').fill('Sun 18:10');
        const signedOut = await send();
        assert.equal(demo.requests[2].sentAuth, false);
        assert.deepEqual(demo.requests[2].payload.followUp, { mode: 'manual', name: 'Sample Learner', classTime: 'Sun 18:10' });

        await open();
        demo.rejectNextAccount();
        await page.locator('[name=description]').fill('Keep this message');
        await page.locator('button[type=submit]').click();
        await page.locator('[name=studentName]').waitFor({state:'visible'});
        assert.equal(await page.locator('[name=description]').inputValue(), 'Keep this message');
        await page.locator('[name=followUp]').uncheck();
        const fallback = await send(null);
        assert.equal(demo.requests.at(-1).sentAuth, false);
        assert.equal(demo.requests.at(-1).payload.description, 'Keep this message');

        const unauth = await page.request.get(host + '/api/bugReports/' + signedIn);
        assert.equal(unauth.status(), 403);
        await page.goto(host + '/inbox');
        const detail = page.locator('[data-report-detail]');
        for (const [id, expected] of [
            [signedIn, /Demo Student.*Mon 19:00.*Sun 18:10.*BanBan account verified/],
            [signedOut, /Sample Learner.*Sun 18:10.*not verified/],
            [anonymous, /Anonymous report/], [fallback, /Keep this message.*Anonymous report/s]
        ]) {
            await page.getByRole('button', { name: new RegExp(id) }).click();
            await detail.getByText(id, { exact:true }).waitFor();
            assert.match(await detail.innerText(), expected);
        }
        assert.deepEqual(errors, []);
    } finally { await browser?.close(); await demo.close(); }
});
